import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Kysely, PostgresDialect, sql } from 'kysely';
import { Pool } from 'pg';
import { databaseOptions } from './config.js';

export interface Database {
  users: { id: string; status: string; adult_confirmed_at: Date | null; onboarding_completed_at: Date | null; closed_at: Date | null; created_at: Date };
  profiles: { user_id: string; handle: string; display_name: string; bio: string | null; coaching_description: string | null; open_to_requests: boolean };
  preferences: { user_id: string; timezone: string; locale: string; display_units: string; rest_seconds: number };
  privacy_settings: { user_id: string; searchable: boolean; allow_friend_requests: boolean; allow_trainer_requests: boolean; allow_alerts: boolean; research_opt_in: boolean };
  session_controls: { provider_session_id: string; owner_id: string; revoked_at: Date | null; expires_at: Date; reauthenticated_at: Date | null };
  trainer_requests: { id: string; client_user_id: string; trainer_user_id: string; status: string; expires_at: Date; created_at: Date; decided_at: Date | null };
  trainer_relationships: { id: string; request_id: string; client_user_id: string; trainer_user_id: string; status: string; accepted_at: Date; terminated_at: Date | null; policy_version: number };
  trainer_permissions: { relationship_id: string; scope: string; is_granted: boolean; data_from: Date | null; expires_at: Date | null; updated_at: Date; granted_at: Date | null; revoked_at: Date | null; updated_by: string };
  permission_events: { id: string; relationship_id: string; scope: string; actor_id: string; action: string; effective_at: Date; policy_version: number };
  blocks: { id: string; blocker_id: string; blocked_id: string; ended_at: Date | null; created_at: Date };
  audit_events: { id: string; actor_id: string | null; subject_id: string | null; relationship_id: string | null; action: string; scope: string | null; decision: string; policy_version: number | null; request_id: string; at_time: Date };
}

@Injectable()
export class Db implements OnModuleDestroy {
  readonly pool: Pool;
  readonly sql: Kysely<Database>;

  constructor() {
    this.pool = new Pool({ ...databaseOptions(), max: 10, connectionTimeoutMillis: 8000, options: '-c search_path=app,public' });
    this.pool.on('error', error => console.warn('Idle database connection closed', error.name));
    this.sql = new Kysely<Database>({ dialect: new PostgresDialect({ pool: this.pool }) });
  }

  async onModuleDestroy() {
    await this.sql.destroy();
  }

  async health(): Promise<void> {
    await sql`select 1`.execute(this.sql);
  }
}
