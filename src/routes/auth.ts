import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { writeAudit } from '../lib/audit';
import { hashPassword, randomId, verifyPassword } from '../lib/crypto';
import { conflict, clientIp, ok, unauthorized } from '../lib/http';
import { enforceRateLimit } from '../lib/rate-limit';
import {
  createSession,
  currentUser,
  destroyCurrentSession,
  requireUser,
  revokeAllSessions
} from '../lib/session';
import { changePasswordSchema, loginSchema, profileSchema, registerSchema } from '../lib/validate';
import { tooMany } from '../lib/http';
import { parseJson } from '../lib/db';

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: string;
  status: string;
  phone: string | null;
  city: string | null;
  preferences: string | null;
  created_at: string;
}

function publicUser(row: UserRow) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    firstName: (row as UserRow & { first_name?: string }).first_name ?? '',
    lastName: (row as UserRow & { last_name?: string }).last_name ?? '',
    role: row.role,
    status: row.status,
    phone: row.phone,
    city: row.city,
    preferences: parseJson<Record<string, unknown>>(row.preferences, {}),
    createdAt: row.created_at
  };
}

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/register', async (c) => {
  const body = registerSchema.parse(await c.req.json());
  const ip = clientIp(c);
  if (!(await enforceRateLimit(c.env.DB, `register:${ip}`, 8, 3600))) throw tooMany();

  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(body.email).first();
  if (existing) throw conflict('این ایمیل قبلاً ثبت شده است.');

  const id = randomId('usr');
  const now = new Date().toISOString();
  const nameParts = body.name.trim().split(/\s+/);
  const firstName = nameParts[0] ?? '';
  const lastName = nameParts.slice(1).join(' ');
  await c.env.DB.prepare(
    `INSERT INTO users (id, email, name, first_name, last_name, password_hash, role, status, phone, city, preferences, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'customer', 'active', ?, NULL, ?, ?, ?)`
  )
    .bind(
      id,
      body.email,
      body.name,
      firstName,
      lastName,
      await hashPassword(body.password),
      body.phone ?? null,
      JSON.stringify({ newsletter: false }),
      now,
      now
    )
    .run();

  await createSession(c, id);
  await writeAudit(c.env.DB, { actorId: id, actorEmail: body.email, action: 'auth.register', entity: 'user', entityId: id, ip });

  const row = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>();
  return ok(c, { user: publicUser(row!) }, 201);
});

authRoutes.post('/login', async (c) => {
  const body = loginSchema.parse(await c.req.json());
  const ip = clientIp(c);
  if (!(await enforceRateLimit(c.env.DB, `login:${ip}:${body.email}`, 10, 900))) throw tooMany();

  const row = await c.env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(body.email).first<UserRow>();
  const valid = row ? await verifyPassword(body.password, row.password_hash) : false;
  if (!row || !valid) {
    await writeAudit(c.env.DB, { actorEmail: body.email, action: 'auth.login_failed', ip });
    throw unauthorized('ایمیل یا رمز عبور نادرست است.');
  }
  if (row.status !== 'active') throw unauthorized('این حساب غیرفعال است.');

  await createSession(c, row.id);
  await writeAudit(c.env.DB, { actorId: row.id, actorEmail: row.email, action: 'auth.login', ip });
  return ok(c, { user: publicUser(row) });
});

authRoutes.post('/logout', async (c) => {
  const user = currentUser(c);
  await destroyCurrentSession(c);
  if (user) await writeAudit(c.env.DB, { actorId: user.id, actorEmail: user.email, action: 'auth.logout', ip: clientIp(c) });
  return ok(c, { loggedOut: true });
});

authRoutes.get('/me', (c) => {
  const user = requireUser(c);
  return ok(c, { user });
});

authRoutes.patch('/me', async (c) => {
  const user = requireUser(c);
  const body = profileSchema.parse(await c.req.json());
  const fields: string[] = [];
  const values: unknown[] = [];
  if (body.name !== undefined) {
    fields.push('name = ?');
    values.push(body.name);
  }
  if (body.phone !== undefined) {
    fields.push('phone = ?');
    values.push(body.phone);
  }
  if (body.city !== undefined) {
    fields.push('city = ?');
    values.push(body.city);
  }
  if (body.preferences !== undefined) {
    fields.push('preferences = ?');
    values.push(JSON.stringify(body.preferences));
  }
  if (!fields.length) return ok(c, { user });
  fields.push('updated_at = ?');
  values.push(new Date().toISOString(), user.id);
  await c.env.DB.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`)
    .bind(...values)
    .run();
  await writeAudit(c.env.DB, {
    actorId: user.id,
    actorEmail: user.email,
    action: 'account.update',
    entity: 'user',
    entityId: user.id,
    ip: clientIp(c)
  });
  const row = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first<UserRow>();
  return ok(c, { user: publicUser(row!) });
});

authRoutes.post('/password', async (c) => {
  const user = requireUser(c);
  const body = changePasswordSchema.parse(await c.req.json());
  const row = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first<{
    password_hash: string;
  }>();
  if (!row || !(await verifyPassword(body.currentPassword, row.password_hash))) {
    throw unauthorized('رمز عبور فعلی نادرست است.');
  }
  await c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
    .bind(await hashPassword(body.newPassword), new Date().toISOString(), user.id)
    .run();
  await revokeAllSessions(c.env.DB, user.id);
  await createSession(c, user.id);
  await writeAudit(c.env.DB, {
    actorId: user.id,
    actorEmail: user.email,
    action: 'account.password_change',
    entity: 'user',
    entityId: user.id,
    ip: clientIp(c)
  });
  return ok(c, { changed: true });
});
