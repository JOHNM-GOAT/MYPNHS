create or replace function private.actor_can_assign(p_actor uuid, p_role public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles ur where ur.user_id = p_actor and ur.role = 'school_head')
      or (p_role in ('teacher', 'learner', 'guardian')
          and exists (select 1 from public.user_roles ur where ur.user_id = p_actor and ur.role = 'registrar'));
$$;

create or replace function public.bootstrap_school_head(p_user_id uuid, p_username text, p_full_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.user_roles where role = 'school_head') then
    return jsonb_build_object('result', 'ALREADY_BOOTSTRAPPED');
  end if;
  insert into public.profiles (id, username, full_name) values (p_user_id, trim(p_username), trim(p_full_name));
  insert into public.user_roles (user_id, role) values (p_user_id, 'school_head');
  return jsonb_build_object('result', 'OK');
end $$;

create or replace function public.provision_profile(
  p_actor uuid, p_user_id uuid, p_username text, p_full_name text, p_roles public.app_role[],
  p_employee_id text default null, p_position text default null, p_specialization text default null,
  p_is_cross_level boolean default false, p_lrn text default null, p_first_name text default null,
  p_last_name text default null, p_guardian_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.app_role;
begin
  if p_actor is null then return jsonb_build_object('result', 'NOT_ALLOWED'); end if;
  if p_roles is null or cardinality(p_roles) = 0 then return jsonb_build_object('result', 'NO_ROLES'); end if;
  foreach r in array p_roles loop
    if not private.actor_can_assign(p_actor, r) then
      return jsonb_build_object('result', 'NOT_ALLOWED', 'role', r);
    end if;
  end loop;
  if coalesce(trim(p_username), '') = '' or coalesce(trim(p_full_name), '') = '' then
    return jsonb_build_object('result', 'INVALID_PROFILE');
  end if;
  if exists (select 1 from public.profiles where username = trim(p_username)) then
    return jsonb_build_object('result', 'USERNAME_TAKEN');
  end if;
  if 'teacher' = any(p_roles) and coalesce(trim(p_employee_id), '') = '' then
    return jsonb_build_object('result', 'MISSING_EMPLOYEE_ID');
  end if;
  if 'learner' = any(p_roles) and (coalesce(p_lrn, '') !~ '^\d{12}$'
      or coalesce(trim(p_first_name), '') = '' or coalesce(trim(p_last_name), '') = '') then
    return jsonb_build_object('result', 'INVALID_LEARNER');
  end if;
  if 'guardian' = any(p_roles) and not exists (
      select 1 from public.guardians g where g.id = p_guardian_id and g.user_id is null) then
    return jsonb_build_object('result', 'INVALID_GUARDIAN');
  end if;

  perform set_config('app.actor_id', p_actor::text, true);
  insert into public.profiles (id, username, full_name) values (p_user_id, trim(p_username), trim(p_full_name));
  insert into public.user_roles (user_id, role) select distinct p_user_id, x from unnest(p_roles) as x;
  if 'teacher' = any(p_roles) then
    insert into public.teachers (user_id, employee_id, position, specialization, is_cross_level)
    values (p_user_id, trim(p_employee_id), coalesce(nullif(trim(p_position), ''), 'Teacher I'),
            nullif(trim(p_specialization), ''), coalesce(p_is_cross_level, false));
  end if;
  if 'learner' = any(p_roles) then
    insert into public.learners (user_id, lrn, first_name, last_name)
    values (p_user_id, p_lrn, trim(p_first_name), trim(p_last_name));
  end if;
  if 'guardian' = any(p_roles) then
    update public.guardians set user_id = p_user_id where id = p_guardian_id;
  end if;
  return jsonb_build_object('result', 'OK');
end $$;

create or replace function public.set_user_roles(p_actor uuid, p_user uuid, p_roles public.app_role[],
                                                 p_employee_id text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_before public.app_role[];
  v_after  public.app_role[] := coalesce(p_roles, '{}'::public.app_role[]);
  r public.app_role;
begin
  select coalesce(array_agg(ur.role), '{}'::public.app_role[]) into v_before
  from public.user_roles ur where ur.user_id = p_user;

  for r in
    select a.x from (select unnest(v_before) except select unnest(v_after)) as a(x)
    union
    select b.y from (select unnest(v_after) except select unnest(v_before)) as b(y)
  loop
    if r in ('learner', 'guardian') then return jsonb_build_object('result', 'NOT_SUPPORTED', 'role', r); end if;
    if not private.actor_can_assign(p_actor, r) then return jsonb_build_object('result', 'NOT_ALLOWED', 'role', r); end if;
  end loop;

  if 'school_head' = any(v_before) and not ('school_head' = any(v_after))
     and (select count(*) from public.user_roles where role = 'school_head') <= 1 then
    return jsonb_build_object('result', 'LAST_SCHOOL_HEAD');
  end if;

  if 'teacher' = any(v_after) and not exists (select 1 from public.teachers where user_id = p_user) then
    if coalesce(trim(p_employee_id), '') = '' then return jsonb_build_object('result', 'MISSING_EMPLOYEE_ID'); end if;
    insert into public.teachers (user_id, employee_id, position) values (p_user, trim(p_employee_id), 'Teacher I');
  end if;

  perform set_config('app.actor_id', p_actor::text, true);
  delete from public.user_roles where user_id = p_user and not (role = any(v_after));
  insert into public.user_roles (user_id, role) select p_user, x from unnest(v_after) as x on conflict do nothing;
  return jsonb_build_object('result', 'OK');
end $$;
