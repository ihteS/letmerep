import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpException, Inject, Param, Patch, Post, Put, Req } from '@nestjs/common';
import { sql } from 'kysely';
import { z } from 'zod';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Db } from './db.js';
import { Bootstrap, Principal, Public, RequestWithPrincipal } from './auth.js';

const uuid = z.string().uuid();
const profileInput = z.strictObject({
  displayName: z.string().trim().min(1).max(80),
  timezone: z.string().min(1).max(64),
  locale: z.string().min(2).max(16).default('en-IN'),
  units: z.enum(['kg', 'lb']).default('kg'),
});
const scopes = z.enum(['workouts','performance','meals','nutrition','weight','measurements','rankings','activity']);
const grantInput = z.strictObject({
  changes: z.array(z.strictObject({
    scope: scopes,
    enabled: z.boolean(),
    dataFrom: z.iso.datetime({ offset: true }).optional(),
    expiresAt: z.iso.datetime({ offset: true }).optional(),
  })).min(1).max(8),
});

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new BadRequestException(result.error.issues.map((issue) => ({ path: issue.path, message: issue.message })));
  return result.data;
}
function actor(req: RequestWithPrincipal): Principal {
  if (!req.principal?.active) throw new ForbiddenException('Complete onboarding or restore account access');
  return req.principal;
}
function version(req: RequestWithPrincipal): number {
  const value = Number(req.headers['if-match']);
  if (!Number.isSafeInteger(value) || value < 1) throw new HttpException('If-Match policy version required', 428);
  return value;
}
async function blocked(db: Db, a: string, b: string): Promise<boolean> {
  const result = await db.sql.selectFrom('blocks').select('id').where('ended_at', 'is', null)
    .where((eb) => eb.or([
      eb.and([eb('blocker_id','=',a),eb('blocked_id','=',b)]),
      eb.and([eb('blocker_id','=',b),eb('blocked_id','=',a)]),
    ])).executeTakeFirst();
  return !!result;
}

@Controller('health')
export class HealthController {
  constructor(@Inject(Db) private readonly db: Db) {}
  @Public() @Get()
  async get() {
    try { await this.db.health(); }
    catch { throw new HttpException('Database unavailable', 503); }
    return { status: 'ok' };
  }
}

@Controller('me')
export class MeController {
  constructor(@Inject(Db) private readonly db: Db) {}

  @Bootstrap() @Post('session')
  async session(@Req() req: RequestWithPrincipal) {
    return this.openSession(req.principal);
  }

  @Bootstrap() @Post('bootstrap')
  async bootstrap(@Req() req: RequestWithPrincipal, @Body() body: unknown) {
    const input = parse(z.strictObject({ adultConfirmed: z.literal(true), noticeVersion: z.string().min(1).max(40) }), body);
    return this.openSession(req.principal, input.noticeVersion);
  }

  private async openSession(p: Principal, noticeVersion?: string) {
    const confirmed = await sql<{ email_confirmed_at: Date | null }>`select email_confirmed_at from auth.users where id = ${p.id}::uuid`.execute(this.db.sql);
    if (!confirmed.rows[0]?.email_confirmed_at) throw new ForbiddenException('Verified email required');
    const onboardingRequired=await this.db.sql.transaction().execute(async (tx) => {
      const inserted = await tx.insertInto('users')
        .values({ id: p.id, status: 'active', adult_confirmed_at: noticeVersion ? new Date() : null, onboarding_completed_at: null, closed_at: null, created_at: new Date() })
        .onConflict((oc) => oc.column('id').doNothing()).returning('id').executeTakeFirst();
      if (inserted) {
        await tx.insertInto('privacy_settings').values({ user_id: p.id, searchable: false, allow_friend_requests: false, allow_trainer_requests: false, allow_alerts: false, research_opt_in: false }).execute();
      }
      const row = await tx.selectFrom('users').select('status').where('id', '=', p.id).executeTakeFirstOrThrow();
      if (row.status !== 'active') throw new ForbiddenException();
      const controlExpiry = new Date(Date.now() + 30 * 86400_000);
      await tx.insertInto('session_controls').values({ provider_session_id: p.sessionId, owner_id: p.id, revoked_at: null, expires_at: controlExpiry, reauthenticated_at: null })
        .onConflict((oc) => oc.column('provider_session_id').doNothing()).execute();
      if(inserted && noticeVersion) {
        const hash=createHash('sha256').update(p.id+noticeVersion).digest('hex');
        await sql`insert into app.consent_events(user_id,purpose,notice_version,locale,action,receipt_hash)
          values(${p.id}::uuid,'account',${noticeVersion},'en-IN','grant',${hash})`.execute(tx);
      }
      const profile=await tx.selectFrom('profiles').select('user_id').where('user_id','=',p.id).executeTakeFirst();
      return !profile;
    });
    return { userId: p.id, onboardingRequired, adultConfirmationRequired: false };
  }

  @Post('reauth')
  async reauth(@Req() req: RequestWithPrincipal, @Body() body: unknown) {
    const p=actor(req);
    const { password }=parse(z.strictObject({ password: z.string().min(1) }),body);
    const account=await sql<{email:string}>`select email from auth.users where id=${p.id}::uuid`.execute(this.db.sql);
    if(!account.rows[0]) throw new ForbiddenException();
    const {readConfig}=await import('./config.js');
    const config=readConfig();
    const response=await fetch(new URL('/auth/v1/token?grant_type=password',config.SUPABASE_URL),{
      method:'POST',
      headers:{'Content-Type':'application/json',apikey:config.SUPABASE_PUBLISHABLE_KEY},
      body:JSON.stringify({email:account.rows[0].email,password}),
    });
    if(!response.ok) throw new HttpException('Reauthentication failed',401);
    const result=await response.json() as {user?:{id?:string};access_token?:string};
    if(result.user?.id!==p.id) throw new HttpException('Reauthentication failed',401);
    if(!result.access_token) throw new HttpException('Reauthentication failed',401);
    const logout=await fetch(new URL('/auth/v1/logout?scope=local',config.SUPABASE_URL),{
      method:'POST',headers:{apikey:config.SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${result.access_token}`},
    });
    if(!logout.ok) throw new HttpException('Could not close verification session',503);
    const until=new Date(Date.now()+5*60_000);
    await this.db.sql.updateTable('session_controls').set({reauthenticated_at:new Date()})
      .where('provider_session_id','=',p.sessionId).where('owner_id','=',p.id).execute();
    return {freshUntil:until.toISOString()};
  }

  @Post('logout')
  async logout(@Req() req:RequestWithPrincipal) {
    const p=actor(req);
    await this.db.sql.updateTable('session_controls').set({revoked_at:new Date()})
      .where('provider_session_id','=',p.sessionId).where('owner_id','=',p.id).execute();
    return {revoked:true};
  }

  @Put('profile')
  async saveProfile(@Req() req: RequestWithPrincipal, @Body() body: unknown) {
    const p = actor(req), input = parse(profileInput, body);
    const zone = await sql<{ valid: boolean }>`select exists(select 1 from pg_timezone_names where name=${input.timezone}) as valid`.execute(this.db.sql);
    if (!zone.rows[0]?.valid) throw new BadRequestException('Unknown timezone');
    const save = () => this.db.sql.transaction().execute(async (tx) => {
      // Generate an opaque handle on insert and preserve it across display name edits.
      await tx.insertInto('profiles').values({
        user_id: p.id, handle: randomBytes(12).toString('hex'), display_name: input.displayName,
        bio: null, coaching_description: null, open_to_requests: false,
      }).onConflict((oc) => oc.column('user_id').doUpdateSet({ display_name: input.displayName })).execute();
      await tx.insertInto('preferences').values({ user_id: p.id, timezone: input.timezone, locale: input.locale, display_units: input.units, rest_seconds: 90 })
        .onConflict((oc) => oc.column('user_id').doUpdateSet({ timezone: input.timezone, locale: input.locale, display_units: input.units })).execute();
      await tx.updateTable('users').set({ onboarding_completed_at: new Date() }).where('id', '=', p.id).execute();
    });
    try {
      await save();
    } catch (error) {
      const dbError = error as { code?: string; constraint?: string };
      if (dbError.code !== '23505' || dbError.constraint !== 'profiles_handle_uq') throw error;
      await save();
    }
    return { displayName: input.displayName, timezone: input.timezone, locale: input.locale, units: input.units };
  }

  @Get('profile')
  async profile(@Req() req: RequestWithPrincipal) {
    const p = actor(req);
    return this.db.sql.selectFrom('profiles').innerJoin('preferences','preferences.user_id','profiles.user_id')
      .select(['profiles.display_name','profiles.bio','profiles.coaching_description','preferences.timezone','preferences.locale','preferences.display_units'])
      .where('profiles.user_id','=',p.id).executeTakeFirst();
  }

  @Get('privacy')
  async privacy(@Req() req: RequestWithPrincipal) {
    const p = actor(req);
    return this.db.sql.selectFrom('privacy_settings').selectAll().where('user_id','=',p.id).executeTakeFirstOrThrow();
  }

  @Patch('privacy')
  async savePrivacy(@Req() req: RequestWithPrincipal, @Body() body: unknown) {
    const p = actor(req);
    const input = parse(z.strictObject({
      searchable: z.boolean().optional(), allowFriendRequests: z.boolean().optional(),
      allowTrainerRequests: z.boolean().optional(), allowAlerts: z.boolean().optional(),
    }).refine((v) => Object.keys(v).length > 0), body);
    const update: Record<string, boolean> = {};
    for (const [key, value] of Object.entries(input)) update[key.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())] = value;
    return this.db.sql.updateTable('privacy_settings').set(update).where('user_id','=',p.id).returningAll().executeTakeFirstOrThrow();
  }
}

@Controller()
export class TrainerController {
  constructor(@Inject(Db) private readonly db: Db) {}

  @Post('trainer-requests')
  async request(@Req() req: RequestWithPrincipal, @Body() body: unknown) {
    const p = actor(req), { trainerUserId } = parse(z.strictObject({ trainerUserId: uuid }), body);
    if (p.id === trainerUserId) throw new BadRequestException('Cannot request yourself');
    if (await blocked(this.db,p.id,trainerUserId)) throw new HttpException('Person unavailable',404);
    const target = await this.db.sql.selectFrom('users').innerJoin('privacy_settings','privacy_settings.user_id','users.id')
      .select(['users.status','privacy_settings.allow_trainer_requests'])
      .where('users.id','=',trainerUserId).executeTakeFirst();
    if (!target || target.status !== 'active' || !target.allow_trainer_requests) throw new HttpException('Person unavailable',404);
    const active = await this.db.sql.selectFrom('trainer_relationships').select('id')
      .where('client_user_id','=',p.id).where('status','=','active').executeTakeFirst();
    if (active) throw new ConflictException('Client already has a trainer');
    try {
      const row = await this.db.sql.insertInto('trainer_requests').values({
        id: randomUUID(), client_user_id:p.id, trainer_user_id:trainerUserId,
        status:'pending',created_at:new Date(),expires_at:new Date(Date.now()+7*86400_000),decided_at:null,
      }).returning(['id','status','expires_at']).executeTakeFirstOrThrow();
      return row;
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Request already pending');
      throw error;
    }
  }

  @Get('trainer-requests')
  async requests(@Req() req: RequestWithPrincipal) {
    const p=actor(req);
    return this.db.sql.selectFrom('trainer_requests').selectAll()
      .where((eb)=>eb.or([eb('client_user_id','=',p.id),eb('trainer_user_id','=',p.id)]))
      .orderBy('created_at','desc').limit(100).execute();
  }

  @Post('trainer-requests/:id/accept')
  async accept(@Req() req: RequestWithPrincipal,@Param('id') id:string) {
    const p=actor(req); parse(uuid,id);
    try {
      return await this.db.sql.transaction().execute(async(tx)=>{
        const request=await tx.selectFrom('trainer_requests').selectAll().where('id','=',id).forUpdate().executeTakeFirst();
        if (!request || request.trainer_user_id!==p.id) throw new HttpException('Request unavailable',404);
        if(request.status!=='pending'||request.expires_at<=new Date()) throw new ConflictException('Request no longer pending');
        await tx.selectFrom('users').select('id').where('id','=',request.client_user_id).forUpdate().executeTakeFirst();
        const existing=await tx.selectFrom('trainer_relationships').select('id').where('client_user_id','=',request.client_user_id).where('status','=','active').executeTakeFirst();
        if(existing) throw new ConflictException('Client already has a trainer');
        const blockedPair=await tx.selectFrom('blocks').select('id').where('ended_at','is',null)
          .where((eb)=>eb.or([eb.and([eb('blocker_id','=',p.id),eb('blocked_id','=',request.client_user_id)]),eb.and([eb('blocker_id','=',request.client_user_id),eb('blocked_id','=',p.id)])])).executeTakeFirst();
        if(blockedPair) throw new HttpException('Request unavailable',404);
        await tx.updateTable('trainer_requests').set({status:'accepted',decided_at:new Date()}).where('id','=',id).execute();
        const link=await tx.insertInto('trainer_relationships').values({id:randomUUID(),request_id:id,client_user_id:request.client_user_id,trainer_user_id:p.id,status:'active',accepted_at:new Date(),terminated_at:null,policy_version:1}).returningAll().executeTakeFirstOrThrow();
        await tx.updateTable('trainer_requests').set({status:'cancelled',decided_at:new Date()}).where('client_user_id','=',request.client_user_id).where('status','=','pending').execute();
        return link;
      });
    } catch(error) {
      if((error as {code?:string}).code==='23505') throw new ConflictException('Client already has a trainer');
      throw error;
    }
  }

  @Post('trainer-requests/:id/reject')
  async reject(@Req() req:RequestWithPrincipal,@Param('id') id:string) {
    const p=actor(req);parse(uuid,id);
    const row=await this.db.sql.updateTable('trainer_requests').set({status:'rejected',decided_at:new Date()})
      .where('id','=',id).where('trainer_user_id','=',p.id).where('status','=','pending')
      .returning(['id','status']).executeTakeFirst();
    if(!row) throw new HttpException('Pending request unavailable',404);
    return row;
  }

  @Delete('trainer-requests/:id')
  async cancel(@Req() req:RequestWithPrincipal,@Param('id') id:string) {
    const p=actor(req);parse(uuid,id);
    const row=await this.db.sql.updateTable('trainer_requests').set({status:'cancelled',decided_at:new Date()})
      .where('id','=',id).where('client_user_id','=',p.id).where('status','=','pending')
      .returning('id').executeTakeFirst();
    if(!row) throw new HttpException('Pending request unavailable',404);
    return {cancelled:true};
  }

  @Get('trainer-relationships')
  async relationships(@Req() req:RequestWithPrincipal) {
    const p=actor(req);
    return this.db.sql.selectFrom('trainer_relationships').selectAll()
      .where((eb)=>eb.or([eb('client_user_id','=',p.id),eb('trainer_user_id','=',p.id)]))
      .orderBy('accepted_at','desc').limit(100).execute();
  }

  @Get('trainer-relationships/:id/permissions')
  async permissions(@Req() req:RequestWithPrincipal,@Param('id') id:string) {
    const p=actor(req);parse(uuid,id);
    const link=await this.db.sql.selectFrom('trainer_relationships').selectAll().where('id','=',id).executeTakeFirst();
    if(!link||(link.client_user_id!==p.id&&link.trainer_user_id!==p.id)) throw new HttpException('Relationship unavailable',404);
    return {policyVersion:link.policy_version,grants:await this.db.sql.selectFrom('trainer_permissions').selectAll().where('relationship_id','=',id).execute()};
  }

  @Patch('trainer-relationships/:id/permissions')
  async grant(@Req() req:RequestWithPrincipal,@Param('id') id:string,@Body() body:unknown) {
    const p=actor(req),expected=version(req),input=parse(grantInput,body);parse(uuid,id);
    if(new Set(input.changes.map(x=>x.scope)).size!==input.changes.length) throw new BadRequestException('Duplicate scope');
    if(input.changes.some((change)=>change.enabled)){
      const control=await this.db.sql.selectFrom('session_controls').select('reauthenticated_at')
        .where('provider_session_id','=',p.sessionId).where('owner_id','=',p.id).executeTakeFirst();
      if(!control?.reauthenticated_at||control.reauthenticated_at.getTime()<Date.now()-5*60_000)
        throw new HttpException('Recent reauthentication required',403);
    }
    return this.db.sql.transaction().execute(async(tx)=>{
      const link=await tx.selectFrom('trainer_relationships').selectAll().where('id','=',id).forUpdate().executeTakeFirst();
      if(!link||link.client_user_id!==p.id) throw new HttpException('Relationship unavailable',404);
      if(link.status!=='active') throw new ConflictException('Relationship ended');
      if(link.policy_version!==expected) throw new HttpException('Policy version changed',412);
      const now=new Date(),next=expected+1;
      for(const change of input.changes) {
        const from=change.enabled?new Date(change.dataFrom??now):null;
        const expires=change.enabled?new Date(change.expiresAt??new Date(now.getTime()+30*86400_000)):null;
        if(change.enabled&&(!from || !expires || from > now || expires <= now || expires <= from)) throw new BadRequestException('Invalid grant period');
        await tx.insertInto('trainer_permissions').values({relationship_id:id,scope:change.scope,is_granted:change.enabled,data_from:from,expires_at:expires,granted_at:change.enabled?now:null,revoked_at:change.enabled?null:now,updated_at:now,updated_by:p.id})
          .onConflict((oc)=>oc.columns(['relationship_id','scope']).doUpdateSet({is_granted:change.enabled,data_from:from,expires_at:expires,granted_at:change.enabled?now:null,revoked_at:change.enabled?null:now,updated_at:now,updated_by:p.id})).execute();
        await tx.insertInto('permission_events').values({id:randomUUID(),relationship_id:id,scope:change.scope,actor_id:p.id,action:change.enabled?'grant':'revoke',effective_at:now,policy_version:next}).execute();
      }
      await tx.updateTable('trainer_relationships').set({policy_version:next}).where('id','=',id).execute();
      return {policyVersion:next,grants:await tx.selectFrom('trainer_permissions').selectAll().where('relationship_id','=',id).execute()};
    });
  }

  @Delete('trainer-relationships/:id/permissions/:scope')
  async revoke(@Req() req:RequestWithPrincipal,@Param('id') id:string,@Param('scope') scope:string) {
    const p=actor(req);parse(uuid,id);parse(scopes,scope);
    return this.db.sql.transaction().execute(async(tx)=>{
      const link=await tx.selectFrom('trainer_relationships').selectAll().where('id','=',id).forUpdate().executeTakeFirst();
      if(!link||link.client_user_id!==p.id) throw new HttpException('Relationship unavailable',404);
      if(link.status!=='active') throw new ConflictException('Relationship ended');
      const now=new Date(),next=link.policy_version+1;
      await tx.updateTable('trainer_permissions').set({is_granted:false,revoked_at:now,updated_at:now,updated_by:p.id})
        .where('relationship_id','=',id).where('scope','=',scope).execute();
      await tx.insertInto('permission_events').values({id:randomUUID(),relationship_id:id,scope,actor_id:p.id,action:'revoke',effective_at:now,policy_version:next}).execute();
      await tx.updateTable('trainer_relationships').set({policy_version:next}).where('id','=',id).execute();
      return {revoked:true,policyVersion:next};
    });
  }

  @Delete('trainer-relationships/:id')
  async terminate(@Req() req:RequestWithPrincipal,@Param('id') id:string) {
    const p=actor(req);parse(uuid,id);
    await this.db.sql.transaction().execute(async(tx)=>{
      const link=await tx.selectFrom('trainer_relationships').selectAll().where('id','=',id).forUpdate().executeTakeFirst();
      if(!link||(link.client_user_id!==p.id&&link.trainer_user_id!==p.id)) throw new HttpException('Relationship unavailable',404);
      if(link.status==='terminated') return;
      const now=new Date();
      await tx.updateTable('trainer_relationships').set({status:'terminated',terminated_at:now,policy_version:link.policy_version+1}).where('id','=',id).execute();
      await tx.updateTable('trainer_permissions').set({is_granted:false,revoked_at:now,updated_at:now,updated_by:link.client_user_id}).where('relationship_id','=',id).execute();
    });
    return {ended:true};
  }

  @Get('trainer/clients')
  async clients(@Req() req:RequestWithPrincipal) {
    const p=actor(req);
    return this.db.sql.selectFrom('trainer_relationships').innerJoin('profiles','profiles.user_id','trainer_relationships.client_user_id')
      .select(['trainer_relationships.id','profiles.display_name','trainer_relationships.policy_version'])
      .where('trainer_relationships.trainer_user_id','=',p.id).where('trainer_relationships.status','=','active').limit(100).execute();
  }
}
