import { CanActivate, ExecutionContext, HttpException, Inject, Injectable, ServiceUnavailableException, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { Db } from './db.js';
import { readConfig } from './config.js';

export const Public = () => SetMetadata('public', true);
export const Bootstrap = () => SetMetadata('bootstrap', true);
export type Principal = { id: string; sessionId: string; exp: number; active: boolean };
export type RequestWithPrincipal = { headers: Record<string, string | undefined>; principal: Principal };

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly config = readConfig();
  private readonly jwks = createRemoteJWKSet(new URL('/auth/v1/.well-known/jwks.json', this.config.SUPABASE_URL));

  constructor(@Inject(Reflector) private readonly reflector: Reflector, @Inject(Db) private readonly db: Db) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>('public', [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest<RequestWithPrincipal>();
    const bearer = /^Bearer (.+)$/.exec(request.headers.authorization ?? '');
    if (!bearer) throw new HttpException('Authentication required', 401);
    const { payload } = await jwtVerify(bearer[1], this.jwks, {
      issuer: `${this.config.SUPABASE_URL.replace(/\/$/, '')}/auth/v1`,
      audience: this.config.SUPABASE_JWT_AUDIENCE,
      algorithms: ['ES256', 'RS256'],
    }).catch((error: unknown) => {
      if (error instanceof TypeError || error instanceof errors.JWKSTimeout ||
          error instanceof errors.JWKSInvalid || (error instanceof errors.JOSEError && error.code === 'ERR_JOSE_GENERIC')) {
        throw new ServiceUnavailableException('Sign-in service unavailable');
      }
      throw new UnauthorizedException('Invalid or expired session');
    });
    if (payload.role !== 'authenticated' || !payload.sub || !payload.session_id || typeof payload.exp !== 'number')
      throw new UnauthorizedException('Invalid token claims');
    const id = String(payload.sub);
    const sessionId = String(payload.session_id);
    try {
      const user = await this.db.sql.selectFrom('users').select(['status']).where('id', '=', id).executeTakeFirst();
      if (user) {
        const session = await this.db.sql.selectFrom('session_controls').select(['revoked_at', 'expires_at'])
          .where('provider_session_id', '=', sessionId).where('owner_id', '=', id).executeTakeFirst();
        if (session?.revoked_at || (session && session.expires_at <= new Date())) throw new UnauthorizedException('Invalid or expired session');
        if (!session && !this.reflector.getAllAndOverride<boolean>('bootstrap', [context.getHandler(), context.getClass()]))
          throw new UnauthorizedException('Invalid or expired session');
      }
      request.principal = { id, sessionId, exp: payload.exp, active: user?.status === 'active' };
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new ServiceUnavailableException('Account service unavailable');
    }
  }
}
