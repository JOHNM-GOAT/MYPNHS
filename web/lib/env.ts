import 'server-only';
import { z } from 'zod';

const Schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
  AUTH_EMAIL_DOMAIN: z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'AUTH_EMAIL_DOMAIN must be a domain'),
});

export type ServerEnv = z.infer<typeof Schema>;

export function serverEnv(): ServerEnv {
  return Schema.parse(process.env);
}
