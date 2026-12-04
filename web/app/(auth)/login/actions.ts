'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { resolveLoginEmail } from '@/lib/auth/resolve-login';

export type LoginState = { error?: string };

const GENERIC = 'Incorrect ID or password, or the account is inactive.';
const Schema = z.object({ loginId: z.string().trim().min(1).max(100), password: z.string().min(1).max(200) });

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = Schema.safeParse({ loginId: formData.get('loginId'), password: formData.get('password') });
  if (!parsed.success) return { error: 'Enter your ID and password.' };
  const email = await resolveLoginEmail(parsed.data.loginId);
  if (!email) return { error: GENERIC };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (error) return { error: GENERIC };
  redirect('/');
}
