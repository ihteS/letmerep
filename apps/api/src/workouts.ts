import { BadRequestException, Body, ConflictException, Controller, Get, HttpException, Inject, Param, Post, Req } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { z } from 'zod';
import { Db } from './db.js';
import { RequestWithPrincipal } from './auth.js';
import { exerciseKey, exerciseSeed, exerciseUUID, validExerciseName } from './exerciseName.js';
import { verifyExercise, type Verification } from './exerciseAI.js';

const uuid = z.string().uuid();
type PersonalExercise = { id: string; label: string; verification: Verification };
const newExercise = z.strictObject({ label: z.string().trim().refine(validExerciseName) });
const workoutInput = z.strictObject({
  sessionId: uuid,
  operationId: uuid,
  baseRevision: z.number().int().min(0),
  startedAt: z.iso.datetime({ offset: true }),
  endedAt: z.iso.datetime({ offset: true }),
  sourceZone: z.string().min(1).max(64),
  state: z.enum(['completed', 'voided']),
  moves: z.array(z.strictObject({
    variationId: uuid,
    sets: z.array(z.strictObject({ reps: z.number().int().min(1).max(1000), loadG: z.number().int().min(0).max(2_000_000) })).min(1).max(30),
  })).max(20),
});

function dayInZone(instant: Date, zone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
    const field = (name: string) => parts.find((part) => part.type === name)?.value;
    return `${field('year')}-${field('month')}-${field('day')}`;
  } catch { throw new BadRequestException('Invalid time zone'); }
}

@Controller('workouts')
export class WorkoutController {
  constructor(@Inject(Db) private readonly db: Db) {}

  @Get('exercises')
  async exercises(@Req() req: RequestWithPrincipal) {
    const owner = this.owner(req);
    const result = await sql<{ id: string; label: string; protocol_code: string; verification: Verification | null }>`
      select id,label,protocol_code,verification from app.exercise_versions
      where owner_id is null or owner_id=${owner}::uuid order by label`.execute(this.db.sql);
    return result.rows;
  }

  protected verify = verifyExercise;

  @Post('exercises')
  async register(@Req() req: RequestWithPrincipal, @Body() body: unknown) {
    const owner = this.owner(req);
    const parsed = newExercise.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Invalid exercise name');
    const { label } = parsed.data;
    const id = exerciseUUID(createHash('sha256').update(exerciseSeed(owner, label)).digest('hex'));
    const saved = await this.db.sql.transaction().execute(async tx => {
      await sql`insert into app.exercises(id,canonical_name) values(${id}::uuid,${label})
        on conflict (id) do nothing`.execute(tx);
      const row = await sql<PersonalExercise>`
        insert into app.exercise_versions(id,exercise_id,revision,label,protocol_code,owner_id,name_key,verification)
        values(${id}::uuid,${id}::uuid,1,${label},'personal-v1',${owner}::uuid,${exerciseKey(label)},'pending')
        on conflict (owner_id,name_key) do update set name_key=excluded.name_key
        returning id,label,verification`.execute(tx);
      return row.rows[0];
    });
    if (saved.verification !== 'pending') return saved;
    // Run inference outside the transaction. Never send account IDs, weights or reps to the model.
    const verification = await this.verify(saved.label);
    if (verification !== 'pending') {
      await sql`update app.exercise_versions set verification=${verification}
        where id=${saved.id}::uuid and owner_id=${owner}::uuid and verification='pending'`.execute(this.db.sql);
    }
    return { ...saved, verification };
  }

  @Post('sync')
  async sync(@Req() req: RequestWithPrincipal, @Body() body: unknown) {
    const owner = this.owner(req);
    const parsed = workoutInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const input = parsed.data;
    if ((input.state === 'completed' && input.moves.length === 0) || (input.state === 'voided' && input.moves.length !== 0))
      throw new BadRequestException('Completed workouts need sets; voided workouts must have none');
    const start = new Date(input.startedAt), end = new Date(input.endedAt);
    if (end < start || end.getTime() > Date.now() + 86_400_000 || end.getTime() - start.getTime() > 86_400_000)
      throw new BadRequestException('Invalid workout time range');
    const localDay = dayInZone(start, input.sourceZone);
    const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex');

    try {
      return await this.db.sql.transaction().execute(async (tx) => {
        const prior = await sql<{ request_hash: string; session_id: string; revision: number }>`
          select request_hash,session_id,revision from app.workout_operations
          where owner_id=${owner}::uuid and operation_id=${input.operationId}::uuid`.execute(tx);
        if (prior.rows[0]) {
          if (prior.rows[0].request_hash !== hash) throw new ConflictException('Operation ID already used');
          return { sessionId: prior.rows[0].session_id, revision: prior.rows[0].revision, replayed: true };
        }
        await sql`insert into app.sessions(id,owner_id) values(${input.sessionId}::uuid,${owner}::uuid)
          on conflict (id) do nothing`.execute(tx);
        const session = await sql<{ owner_id: string; current_rev: number }>`
          select owner_id,current_rev from app.sessions where id=${input.sessionId}::uuid for update`.execute(tx);
        if (session.rows[0]?.owner_id !== owner) throw new HttpException('Workout unavailable', 404);
        if (session.rows[0].current_rev !== input.baseRevision) throw new ConflictException('Workout changed on another device');
        const next = input.baseRevision + 1;
        await sql`insert into app.session_revisions(session_id,revision,state,started_at,ended_at,source_zone,local_day)
          values(${input.sessionId}::uuid,${next},${input.state},${start},${end},${input.sourceZone},${localDay}::date)`.execute(tx);
        if (input.moves.length) {
          // One round trip for the entire ordered workout, including repeated variations.
          const saved = await sql<{ count: number }>`
            with moves as (
              select position::int, (value->>'variationId')::uuid as variation, value->'sets' as sets
              from jsonb_array_elements(${JSON.stringify(input.moves)}::jsonb) with ordinality as m(value,position)
            ), inserted as (
              insert into app.session_moves(id,session_id,revision,variation_id,position)
              select gen_random_uuid(),${input.sessionId}::uuid,${next},v.id,m.position
              from moves m join app.exercise_versions v on v.id=m.variation
              where v.owner_id is null or v.owner_id=${owner}::uuid
              returning id,position
            ), entries as (
              insert into app.workout_sets(id,move_id,position,reps,load_g)
              select gen_random_uuid(),i.id,s.position::int,(s.value->>'reps')::int,(s.value->>'loadG')::int
              from inserted i join moves m using(position)
              cross join lateral jsonb_array_elements(m.sets) with ordinality as s(value,position)
            )
            select count(*)::int as count from inserted`.execute(tx);
          if (saved.rows[0].count !== input.moves.length) throw new BadRequestException('Unknown exercise variation');
        }
        await sql`update app.sessions set current_rev=${next},deleted_at=${input.state === 'voided' ? end : null}
          where id=${input.sessionId}::uuid`.execute(tx);
        await sql`insert into app.workout_operations(owner_id,operation_id,request_hash,session_id,revision)
          values(${owner}::uuid,${input.operationId}::uuid,${hash},${input.sessionId}::uuid,${next})`.execute(tx);
        await sql`insert into app.changes(owner_id,resource_kind,resource_uuid,revision,deleted)
          values(${owner}::uuid,'workout',${input.sessionId}::uuid,${next},${input.state === 'voided'})`.execute(tx);
        return { sessionId: input.sessionId, revision: next, replayed: false };
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Operation or workout changed; refresh and retry');
      throw error;
    }
  }

  @Get()
  async history(@Req() req: RequestWithPrincipal) {
    const owner = this.owner(req);
    const result = await sql<{ id: string; revision: number; started_at: Date; ended_at: Date; source_zone: string; local_day: string;
      set_count: number; move_count: number; first_exercise: string; exercise_labels: string[]; volume_g: number }>`
      select s.id,r.revision,r.started_at,r.ended_at,r.source_zone,to_char(r.local_day,'YYYY-MM-DD') as local_day,
        count(ws.id)::int as set_count, count(distinct m.id)::int as move_count,
        array_agg(distinct v.label) filter (where v.label is not null) as exercise_labels,
        coalesce(sum(ws.load_g::bigint * ws.reps), 0)::double precision as volume_g,
        max(v.label) filter (where m.position=1) as first_exercise
      from app.sessions s
      join app.session_revisions r on r.session_id=s.id and r.revision=s.current_rev
      left join app.session_moves m on m.session_id=r.session_id and m.revision=r.revision
      left join app.exercise_versions v on v.id=m.variation_id
      left join app.workout_sets ws on ws.move_id=m.id
      where s.owner_id=${owner}::uuid and s.deleted_at is null
      group by s.id,r.revision,r.started_at,r.ended_at,r.source_zone,r.local_day
      order by r.started_at desc limit 100`.execute(this.db.sql);
    return result.rows;
  }

  @Get(':id')
  async detail(@Req() req: RequestWithPrincipal, @Param('id') id: string) {
    const owner = this.owner(req);
    if (!uuid.safeParse(id).success) throw new BadRequestException('Invalid workout ID');
    const header = await sql<{ id: string; revision: number; started_at: Date; ended_at: Date; source_zone: string; local_day: string }>`
      select s.id,r.revision,r.started_at,r.ended_at,r.source_zone,to_char(r.local_day,'YYYY-MM-DD') as local_day
      from app.sessions s join app.session_revisions r on r.session_id=s.id and r.revision=s.current_rev
      where s.id=${id}::uuid and s.owner_id=${owner}::uuid and s.deleted_at is null`.execute(this.db.sql);
    if (!header.rows[0]) throw new HttpException('Workout unavailable', 404);
    const rows = await sql<{ move_id: string; variation_id: string; label: string; move_position: number; set_position: number; reps: number; load_g: number }>`
      select m.id as move_id,m.variation_id,v.label,m.position as move_position,
        ws.position as set_position,ws.reps,ws.load_g
      from app.session_moves m join app.exercise_versions v on v.id=m.variation_id
      join app.workout_sets ws on ws.move_id=m.id
      where m.session_id=${id}::uuid and m.revision=${header.rows[0].revision}
      order by m.position,ws.position`.execute(this.db.sql);
    const moves: Array<{ variationId: string; label: string; sets: Array<{ reps: number; loadG: number }> }> = [];
    for (const row of rows.rows) {
      if (!moves[row.move_position - 1]) moves[row.move_position - 1] = { variationId: row.variation_id, label: row.label, sets: [] };
      moves[row.move_position - 1].sets.push({ reps: row.reps, loadG: row.load_g });
    }
    return { ...header.rows[0], moves };
  }

  private owner(req: RequestWithPrincipal) {
    if (!req.principal?.active) throw new HttpException('Complete onboarding or restore account access', 403);
    return req.principal.id;
  }
}
