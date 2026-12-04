-- Reference data for local development. Edit codes/names to match PNHS strands.
insert into public.programs (code, name) values
  ('STEM',    'Science, Technology, Engineering and Mathematics'),
  ('ABM',     'Accountancy, Business and Management'),
  ('HUMSS',   'Humanities and Social Sciences'),
  ('TVL-ICT', 'TVL – Information and Communications Technology')
on conflict (code) do nothing;
