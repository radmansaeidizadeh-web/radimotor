export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  IMAGES?: R2Bucket;
  SESSION_SECRET: string;
  ENVIRONMENT?: string;
  SESSION_TTL_DAYS?: string;
  ALLOWED_ORIGINS?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'customer' | 'admin';
  status: string;
  phone: string | null;
  city: string | null;
  preferences: Record<string, unknown>;
  createdAt: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    user: AuthUser | null;
    sessionId: string | null;
    requestId: string;
  };
};
