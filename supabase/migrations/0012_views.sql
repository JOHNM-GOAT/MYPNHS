-- Guide §11.3: weekly per-learner summary. security_invoker = true, so the caller's RLS on
-- attendance_records / class_sessions applies (an adviser sees only their section, etc.).
create or replace view public.v_weekly_learner_summary with (security_invoker = true) as
select ar.learner_id,
       cs.session_date - (extract(isodow from cs.session_date)::int - 1) as week_start,
       count(*)                                                               as records,
       count(*) filter (where ar.status = 'present')                          as present,
       count(*) filter (where ar.status = 'late')                             as late,
       count(*) filter (where ar.status = 'absent')                           as absent,
       count(*) filter (where ar.status = 'cut_class')                        as cut,
       count(*) filter (where ar.status = 'excused')                          as excused,
       count(*) filter (where ar.status = 'early_dismissal')                  as early_dismissal,
       count(*) filter (where ar.entry_method = 'manual')                     as manual_entries,
       count(*) filter (where (ar.status = 'late' and not ar.is_excused) or ar.status = 'cut_class') as strikes,
       round(avg(ar.engagement) filter (where ar.status in ('present','late','early_dismissal')), 1) as avg_engagement
from public.attendance_records ar
join public.class_sessions cs on cs.id = ar.session_id
group by 1, 2;

revoke all on public.v_weekly_learner_summary from anon;
grant select on public.v_weekly_learner_summary to authenticated;
