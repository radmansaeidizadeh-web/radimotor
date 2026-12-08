import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppEnv, AuthUser, Env } from '../env';
import { randomId, randomToken, sha256 } from './crypto';
import { forbidden, unauthorized } from './http';

export const SESSION_COOKIE = 'rm_session';

function ttlSeconds(env: Env): number {
  const days = Number.parseInt(env.SESSION_TTL_DAYS || '30', 10);
  return (Number.isFinite(days) && days > 0 ? days : 30) * 24 * 60 * 60;
}

async function hashToken(env: Env, token: string): Promise<string> {
  return sha256(`${env.SESSION_SECRET}:${token}`);
}

interface SessionRow {
  id: string;
  user_id: string;
  expires_at: string;
  email: string;
  name: string;
  role: string;
  status: string;
  phone: string | null;
  city: string | null;
  preferences: string | null;
  created_at: string;
}

export async function createSession(c: Context<AppEnv>, userId: string): Promise<void> {
  const env = c.env;
  const token = randomToken(32);
  const tokenHash = await hashToken(env, token);
  const ttl = ttlSeconds(env);
  const now = new Date();
  const expires = new Date(now.getTime() + ttl * 1000);
  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, user_agent, ip, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      randomId('ses'),
      userId,
      tokenHash,
      (c.req.header('user-agent') || '').slice(0, 255),
      c.req.header('cf-connecting-ip') || '',
      now.toISOString(),
      expires.toISOString()
    )
    .run();

  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.ENVIRONMENT === 'production',
    sameSite: 'Lax',
    path: '/',
    maxAge: ttl
  });
}

export async function destroyCurrentSession(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const tokenHash = await hashToken(c.env, token);
    await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
      .bind(new Date().toISOString(), tokenHash)
      .run();
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

export async function revokeAllSessions(db: D1Database, userId: string): Promise<void> {
  await db
    .prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
    .bind(new Date().toISOString(), userId)
    .run();
}

export async function loadUser(c: Context<AppEnv>): Promise<AuthUser | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await hashToken(c.env, token);
  const row = await c.env.DB.prepare(
    `SELECT s.id, s.user_id, s.expires_at, u.email, u.name, u.role, u.status, u.phone, u.city, u.preferences, u.created_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.revoked_at IS NULL LIMIT 1`
  )
    .bind(tokenHash)
    .first<SessionRow>();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), row.id)
      .run();
    return null;
  }
  if (row.status !== 'active') return null;
  return {
    id: row.user_id,
    email: row.email,
    name: row.name,
    role: row.role === 'admin' ? 'admin' : 'customer',
    status: row.status,
    phone: row.phone,
    city: row.city,
    preferences: parseJson(row.preferences),
    createdAt: row.created_at
  };
}

export function currentUser(c: Context<AppEnv>): AuthUser | null {
  return c.get('user') ?? null;
}

export function requireUser(c: Context<AppEnv>): AuthUser {
  const user = currentUser(c);
  if (!user) throw unauthorized();
  return user;
}

export function requireAdmin(c: Context<AppEnv>): AuthUser {
  const user = requireUser(c);
  if (user.role !== 'admin') throw forbidden();
  return user;
}

function parseJson(value: string | null): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}
