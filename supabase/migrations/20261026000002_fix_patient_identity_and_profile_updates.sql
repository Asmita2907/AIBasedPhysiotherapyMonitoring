-- Additive Migration: Fix Patient Identity, Profile Updates, and Query Performance
-- Preserves all existing tables, records, and relationships.

-- 1. Support optional age on patient_profiles if not present
alter table public.patient_profiles
  add column if not exists age integer check (age is null or (age >= 1 and age <= 130));

-- 2. Allow authenticated users (both patients and physiotherapists) to update their own profile full_name.
--    Role modification is explicitly forbidden at the database check level.
drop policy if exists "profiles: users can update own profile" on public.profiles;
create policy "profiles: users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

-- 3. Enhance public.is_assigned_physio_of to recognize all valid assignment relationships:
--    - Active/assigned rows in physiotherapist_patient_assignments (supporting either physiotherapist_id or physio_id column)
--    - Repetitions routed or assigned to this physiotherapist
--    - Completed reviews authored by this physiotherapist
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
      and (a.physiotherapist_id = auth.uid() or a.physio_id = auth.uid())
      and (a.assignment_status = 'active' or a.assignment_status is null or a.assignment_status = 'assigned')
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

-- 4. Re-apply profiles read policy using the enhanced helper so physiotherapists can ALWAYS
--    read assigned patient profiles and display real patient names.
drop policy if exists "profiles: read own, assigned, or assigned patients" on public.profiles;
create policy "profiles: read own, assigned, or assigned patients"
  on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_assigned_physio_of(id)
    or exists (
      select 1 from public.physiotherapist_patient_assignments a
      where a.patient_id = auth.uid()
        and (a.physiotherapist_id = public.profiles.id or a.physio_id = public.profiles.id)
        and (a.assignment_status = 'active' or a.assignment_status is null or a.assignment_status = 'assigned')
    )
  );

-- 5. Performance indexes on frequently joined relationship columns
create index if not exists idx_ppa_patient_physio
  on public.physiotherapist_patient_assignments (patient_id, physiotherapist_id);

create index if not exists idx_reps_patient_physio
  on public.reps (patient_id, assigned_physio_id);

create index if not exists idx_patient_profiles_user
  on public.patient_profiles (user_id);

create index if not exists idx_physio_profiles_user
  on public.physiotherapist_profiles (user_id);
