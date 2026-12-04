import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { createSection, deleteSection } from './actions';

export default async function SectionsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const [{ data: sections }, { data: programs }, { data: teachers }, { data: rooms }, { data: current }] = await Promise.all([
    supabase
      .from('sections')
      .select('id, school_year, grade_level, name, programs(code), adviser:teachers(profiles(full_name)), rooms(name)')
      .order('school_year', { ascending: false })
      .order('name'),
    supabase.from('programs').select('id, code').order('code'),
    supabase.from('teachers').select('user_id, profiles(full_name)'),
    supabase.from('rooms').select('id, name').order('name'),
    supabase.from('terms').select('school_year').eq('is_current', true).maybeSingle(),
  ]);
  return (
    <section className="space-y-6">
      <h1 className="page-title">Sections</h1>
      <Banner searchParams={searchParams} />
      <form action={createSection} className="card grid gap-3 md:grid-cols-3 md:items-end">
        <label className="field">School year<input name="school_year" required defaultValue={current?.school_year ?? ''} placeholder="2026-2027" className="input" /></label>
        <label className="field">
          Grade
          <select name="grade_level" className="input"><option value="11">11</option><option value="12">12</option></select>
        </label>
        <label className="field">
          Program
          <select name="program_id" required className="input">
            {(programs ?? []).map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
          </select>
        </label>
        <label className="field">Section name<input name="name" required maxLength={60} placeholder="11 – STEM A" className="input" /></label>
        <label className="field">
          Adviser
          <select name="adviser_id" className="input">
            <option value="">— none —</option>
            {(teachers ?? []).map((t) => <option key={t.user_id} value={t.user_id}>{t.profiles?.full_name}</option>)}
          </select>
        </label>
        <label className="field">
          Home room
          <select name="home_room_id" className="input">
            <option value="">— none —</option>
            {(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <SubmitButton>Add section</SubmitButton>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="bg-lavender text-xs uppercase text-muted">
            <tr><th className="p-3">Section</th><th className="p-3">S.Y.</th><th className="p-3">Program</th><th className="p-3">Adviser</th><th className="p-3">Home room</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {(sections ?? []).map((s) => (
              <tr key={s.id} className="border-t">
                <td className="p-3 font-medium">{s.name}</td>
                <td className="p-3">{s.school_year}</td>
                <td className="p-3">{s.programs?.code}</td>
                <td className="p-3">{s.adviser?.profiles?.full_name ?? '—'}</td>
                <td className="p-3">{s.rooms?.name ?? '—'}</td>
                <td className="p-3">
                  <form action={deleteSection}>
                    <input type="hidden" name="id" value={s.id} />
                    <SubmitButton variant="danger">Delete</SubmitButton>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
