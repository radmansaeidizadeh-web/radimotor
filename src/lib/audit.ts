import { randomId } from './crypto';

export interface AuditInput {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  meta?: Record<string, unknown> | null;
  ip?: string | null;
}

export async function writeAudit(db: D1Database, input: AuditInput): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO audit_logs (id, actor_id, actor_email, action, entity, entity_id, meta, ip, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        randomId('aud'),
        input.actorId ?? null,
        input.actorEmail ?? null,
        input.action,
        input.entity ?? null,
        input.entityId ?? null,
        input.meta ? JSON.stringify(input.meta) : null,
        input.ip ?? null,
        new Date().toISOString()
      )
      .run();
  } catch (error) {
    console.error('audit_log_failed', error);
  }
}
