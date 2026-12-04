export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function Banner({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const error = first(sp.error);
  const ok = first(sp.ok);
  if (error) return <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>;
  if (ok) return <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">{ok}</p>;
  return null;
}
