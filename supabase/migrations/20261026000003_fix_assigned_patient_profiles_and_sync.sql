-- Migration: Fix Assigned Patient Profiles, Relationship Consistency, and Name/Email Synchronization
-- Uses the actual live Supabase schema:
--   physiotherapist_patient_assignments: id, patient_id, physio_id, created_at
--   profiles: id, email, full_name, role, created_at
--   patient_profiles: user_id, injury_or_pain_location, injury_or_pain_type, description, duration, movement_limitations TEXT, created_at, updated_at

-- 1. Helper function: verify if authenticated user is a physiotherapist
create or replace function public.is_physio()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'physio'
  );
$$;

-- Helper used by assignment policies without querying profiles under caller RLS.
create or replace function public.is_physio_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = p_user_id and role = 'physio'
  );
$$;

revoke all on function public.is_physio_user(uuid) from public, anon;
grant execute on function public.is_physio_user(uuid) to authenticated;

-- 2. Authorization helper: verify if the authenticated user is the assigned physiotherapist of a patient
create or replace function public.is_assigned_physio_of(p_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.physiotherapist_patient_assignments a
    where a.patient_id = p_patient_id
      and a.physio_id = auth.uid()
  ) or exists (
    select 1
    from public.reps r
    where r.patient_id = p_patient_id
      and r.assigned_physio_id = auth.uid()
  ) or exists (
    select 1
    from public.reviews rev
    join public.reps r on r.id = rev.rep_id
    where r.patient_id = p_patient_id
      and rev.physio_id = auth.uid()
  );
$$;

revoke all on function public.is_assigned_physio_of(uuid) from public, anon;
grant execute on function public.is_assigned_physio_of(uuid) to authenticated;

-- 3. Row Level Security policies on public.physiotherapist_patient_assignments
alter table public.physiotherapist_patient_assignments enable row level security;

drop policy if exists "assignments: physios can read own assignments" on public.physiotherapist_patient_assignments;
create policy "assignments: physios can read own assignments"
  on public.physiotherapist_patient_assignments
  for select
  to authenticated
  using (physio_id = auth.uid());

drop policy if exists "assignments: patients can read own assignments" on public.physiotherapist_patient_assignments;
create policy "assignments: patients can read own assignments"
  on public.physiotherapist_patient_assignments
  for select
  to authenticated
  using (patient_id = auth.uid());

drop policy if exists "assignments: patient selects own physio" on public.physiotherapist_patient_assignments;
drop policy if exists "assignments: authenticated can insert" on public.physiotherapist_patient_assignments;
create policy "assignments: patient selects own physio"
  on public.physiotherapist_patient_assignments
  for insert
  to authenticated
  with check (
    patient_id = auth.uid()
    and public.is_physio_user(physio_id)
  );

drop policy if exists "assignments: physios can update own assignments" on public.physiotherapist_patient_assignments;
create policy "assignments: physios can update own assignments"
  on public.physiotherapist_patient_assignments
  for update
  to authenticated
  using (physio_id = auth.uid())
  with check (physio_id = auth.uid());

-- 4. Row Level Security policies on public.profiles
alter table public.profiles enable row level security;

drop policy if exists "profiles: read own, assigned, or assigned patients" on public.profiles;
drop policy if exists "profiles: read own or as physio" on public.profiles;
drop policy if exists "profiles: patient reads assigned physio" on public.profiles;
create policy "profiles: read own, assigned, or assigned patients"
  on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_assigned_physio_of(id)
    or exists (
      select 1
      from public.physiotherapist_patient_assignments a
      where a.patient_id = auth.uid()
        and a.physio_id = public.profiles.id
    )
  );

drop policy if exists "profiles: users can insert own profile" on public.profiles;
create policy "profiles: users can insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (id = auth.uid());

drop policy if exists "profiles: users can update own profile" on public.profiles;
create policy "profiles: users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- 5. Row Level Security policies on public.patient_profiles
alter table public.patient_profiles enable row level security;

drop policy if exists "patient_profiles: physios can read assigned patients" on public.patient_profiles;
create policy "patient_profiles: physios can read assigned patients"
  on public.patient_profiles
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_assigned_physio_of(user_id)
  );

-- 6. Dedicated Secure RPC function for physiotherapists to retrieve assigned patient profiles
-- Drop first because PostgreSQL cannot change an existing function's TABLE return type via CREATE OR REPLACE.
drop function if exists public.get_assigned_patient_profiles();
create function public.get_assigned_patient_profiles()
returns table (
  id uuid,
  full_name text,
  email text,
  role text,
  injury_location text,
  injury_type text,
  description text,
  duration text,
  movement_limitations text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  -- Restrict access strictly to authenticated physiotherapists
  if not public.is_physio() then
    return;
  end if;

  return query
  select distinct
    p.id,
    p.full_name,
    p.email,
    p.role::text,
    pp.injury_or_pain_location,
    pp.injury_or_pain_type,
    pp.description,
    pp.duration,
    pp.movement_limitations
  from public.physiotherapist_patient_assignments a
  join public.profiles p on p.id = a.patient_id
  left join public.patient_profiles pp on pp.user_id = p.id
  where a.physio_id = auth.uid()
  order by p.full_name;
end;
$$;
grant execute on function public.get_assigned_patient_profiles() to authenticated;

-- 7. Preserve and backfill existing profile data from auth.users metadata if blank
update public.profiles p
set
  email = coalesce(nullif(trim(p.email), ''), u.email),
  full_name = case
    when p.full_name is null or trim(p.full_name) = '' or p.full_name like 'Patient (%'
      then coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), p.full_name)
    else p.full_name
  end
from auth.users u
where p.id = u.id
  and (
    (p.email is null or trim(p.email) = '')
    or (p.full_name is null or trim(p.full_name) = '' or p.full_name like 'Patient (%')
  );

-- 8. Enhanced handle_new_user trigger aligned with live schema
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text;
  patient_details jsonb;
  physio_details jsonb;
  movement_values text;
  years_experience integer;
  selected_physio uuid;
  user_full_name text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'patient');
  if requested_role not in ('patient', 'physio') then
    requested_role := 'patient';
  end if;

  user_full_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), '');

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    user_full_name,
    requested_role
  )
  on conflict (id) do update set
    email = case
      when excluded.email is not null and excluded.email <> '' then excluded.email
      else public.profiles.email
    end,
    full_name = case
      when excluded.full_name is not null and excluded.full_name <> '' then excluded.full_name
      else public.profiles.full_name
    end,
    role = excluded.role;

  patient_details := new.raw_user_meta_data -> 'patient_details';
  physio_details := new.raw_user_meta_data -> 'physio_details';

  if requested_role = 'patient' and patient_details is not null then
    -- Live column is TEXT. Preserve array-style frontend input as a readable comma-separated string.
    movement_values := case
      when jsonb_typeof(patient_details -> 'movementLimitations') = 'array' then
        (select string_agg(value, ', ')
         from jsonb_array_elements_text(patient_details -> 'movementLimitations') as item(value))
      when nullif(trim(patient_details ->> 'movementLimitations'), '') is not null then
        patient_details ->> 'movementLimitations'
      else null
    end;

    insert into public.patient_profiles (
      user_id, injury_or_pain_location, injury_or_pain_type, description, duration, movement_limitations
    ) values (
      new.id,
      coalesce(patient_details ->> 'injuryLocation', 'Not specified'),
      coalesce(patient_details ->> 'injuryType', 'Not specified'),
      coalesce(patient_details ->> 'description', ''),
      coalesce(patient_details ->> 'duration', 'Not specified'),
      movement_values
    )
    on conflict (user_id) do update set
      injury_or_pain_location = excluded.injury_or_pain_location,
      injury_or_pain_type = excluded.injury_or_pain_type,
      description = excluded.description,
      duration = excluded.duration,
      movement_limitations = excluded.movement_limitations,
      updated_at = now();

    begin
      selected_physio := nullif(patient_details ->> 'selectedPhysioId', '')::uuid;
    exception when invalid_text_representation then
      selected_physio := null;
    end;

    if selected_physio is not null and exists (
      select 1 from public.profiles p where p.id = selected_physio and p.role = 'physio'
    ) then
      insert into public.physiotherapist_patient_assignments (
        physio_id, patient_id
      ) values (
        selected_physio, new.id
      )
      on conflict do nothing;
    end if;
  elsif requested_role = 'physio' and physio_details is not null then
    begin
      years_experience := greatest(0, coalesce(nullif(physio_details ->> 'experienceYears', '')::integer, 0));
    exception when invalid_text_representation then
      years_experience := 0;
    end;

    insert into public.physiotherapist_profiles (
      user_id, degree, specialization, experience_years, registration_number
    ) values (
      new.id,
      coalesce(nullif(trim(physio_details ->> 'qualification'), ''), 'Not specified'),
      coalesce(nullif(trim(physio_details ->> 'specialization'), ''), 'Not specified'),
      years_experience,
      nullif(trim(physio_details ->> 'registration'), '')
    )
    on conflict (user_id) do update set
      degree = case
        when excluded.degree is not null and excluded.degree <> '' and excluded.degree <> 'Not specified'
          then excluded.degree
        else public.physiotherapist_profiles.degree
      end,
      specialization = case
        when excluded.specialization is not null and excluded.specialization <> '' and excluded.specialization <> 'Not specified'
          then excluded.specialization
        else public.physiotherapist_profiles.specialization
      end,
      experience_years = excluded.experience_years,
      registration_number = coalesce(excluded.registration_number, public.physiotherapist_profiles.registration_number),
      updated_at = now();
  end if;

  return new;
end;
$$;

-- Ensure trigger is active on auth.users
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 9. Directory function for patient onboarding (aligned with live schema)
create or replace function public.list_available_physiotherapists()
returns table (
  id uuid,
  full_name text,
  email text,
  qualification text,
  specialization text,
  experience_years integer,
  biography text,
  professional_registration text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.full_name,
    p.email,
    coalesce(pp.degree, 'Physiotherapist'::text) as qualification,
    coalesce(pp.specialization, 'General Physiotherapy'::text) as specialization,
    coalesce(pp.experience_years, 0) as experience_years,
    null::text as biography,
    pp.registration_number as professional_registration
  from public.profiles p
  left join public.physiotherapist_profiles pp on pp.user_id = p.id
  where p.role = 'physio'
  order by p.full_name;
$$;
grant execute on function public.list_available_physiotherapists() to anon, authenticated;