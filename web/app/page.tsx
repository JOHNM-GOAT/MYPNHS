import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/require-user';
import { homeFor } from '@/lib/auth/route-guard';

export default async function Home() {
  const user = await getCurrentUser();
  redirect(user ? homeFor(user.roles) : '/login');
}
