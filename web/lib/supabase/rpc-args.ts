import type { Database } from '@/lib/database.types';

type Fns = Database['public']['Functions'];

/**
 * `supabase gen types` types SQL function arguments as non-null, but plpgsql accepts NULL for any of
 * them. Build the arguments with this helper: names and value types are still checked, nulls allowed.
 */
export function rpcArgs<F extends keyof Fns>(args: { [K in keyof Fns[F]['Args']]-?: Fns[F]['Args'][K] | null }): Fns[F]['Args'] {
  return args as unknown as Fns[F]['Args'];
}
