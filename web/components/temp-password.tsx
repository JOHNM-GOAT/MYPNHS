export function TempPassword({ name, username, password }: { name: string; username: string; password: string }) {
  return (
    <div role="status" className="space-y-1 rounded-2xl border border-accent/60 bg-accent-soft p-5 text-sm text-[#3d2f06]">
      <p className="text-base font-bold">Account ready for {name}</p>
      <p>Login ID: <code className="font-semibold">{username}</code></p>
      <p>Temporary password: <code className="rounded-md bg-white px-2 py-0.5 text-lg font-bold tracking-wide">{password}</code></p>
      <p className="pt-1 text-xs text-[#6b5310]">Shown only once. The user must change it at first sign-in.</p>
    </div>
  );
}
