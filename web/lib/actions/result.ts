import 'server-only';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

/** End a form action with an error banner on `path`. */
export function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

/** End a form action successfully: refresh `path` and show a success banner. */
export function done(path: string, message = 'Saved.'): never {
  revalidatePath(path);
  redirect(`${path}?ok=${encodeURIComponent(message)}`);
}
