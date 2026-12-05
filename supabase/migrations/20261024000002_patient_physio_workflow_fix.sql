-- Patient and Physiotherapist review workflow: RLS policies, assignment routing, and secure views.
-- Apply after all existing migrations.

-- 1. Ensure RLS on physiotherapist_patient_assignments allows authenticated patients and physios to read their assignments.
alter table public.physiotherapist_patient_assignments enable row level security;

drop policy if exists "assignments: patients can read own assignments" on public.physiotherapist_patient_assignments;
create policy "assignments: patients can read own assignments"
  on public.physiotherapist_patient_assignments
  for select
  to authenticated
  using (patient_id = auth.uid());

drop policy if exists "assignments: physios can read own assignments" on public.physiotherapist_patient_assignments;
create policy "assignments: physios can read own assignments"
  on public.physiotherapist_patient_assignments
  for select
  to authenticated
  using (physio_id = auth.uid());

drop policy if exists "assignments: patient selects own physio" on public.physiotherapist_patient_assignments;
drop policy if exists "assignments: authenticated can insert" on public.physiotherapist_patient_assignments;
create policy "assignments: patient selects own physio"
  on public.physiotherapist_patient_assignments
  for insert
  to authenticated
  with check (
    patient_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = physio_id and p.role = 'physio')
  );

-- 2. Allow patients to read the profile of their assigned physiotherapist.
drop policy if exists "profiles: patient reads assigned physio" on public.profiles;
create policy "profiles: patient reads assigned physio"
  on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_physio()
    or exists (
      select 1 from public.physiotherapist_patient_assignments a
      where a.patient_id = auth.uid() and a.physio_id = profiles.id
    )
  );

-- 3. Allow patients to read the professional profile of their assigned physiotherapist.
drop policy if exists "physio_profiles: patients can read assigned physio" on public.physiotherapist_profiles;
create policy "physio_profiles: patients can read assigned physio"
  on public.physiotherapist_profiles
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.physiotherapist_patient_assignments a
      where a.patient_id = auth.uid() and a.physio_id = physiotherapist_profiles.user_id
    )
  );

-- 4. Secure RPC function to return the assigned physiotherapist for the current authenticated patient.
create or replace function public.get_my_physiotherapist()
returns table (
  id uuid,
  full_name text,
  email text,
  qualification text,
  specialization text,
  experience_years integer,
  biography text,
  professional_registration text,
  assignment_status text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return query
  select
    p.id,
    p.full_name,
    p.email,
    coalesce(pp.degree, 'Physiotherapist'::text) as qualification,
    coalesce(pp.specialization, 'General Physiotherapy'::text) as specialization,
    coalesce(pp.experience_years, 0) as experience_years,
    null::text as biography,
    pp.registration_number as professional_registration,
    'active'::text as assignment_status
  from public.physiotherapist_patient_assignments a
  join public.profiles p on p.id = a.physio_id and p.role = 'physio'
  left join public.physiotherapist_profiles pp on pp.user_id = p.id
  where a.patient_id = auth.uid()
  order by a.created_at desc
  limit 1;
end;
$$;
grant execute on function public.get_my_physiotherapist() to authenticated;

-- 5. Prepare rep: route flagged reps to the assigned physiotherapist.
create or replace function public.prepare_rep()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.review_status := case when new.needs_review then 'pending' else 'not_required' end;
  select a.physio_id into new.assigned_physio_id
  from public.physiotherapist_patient_assignments a
  join public.profiles p on p.id = a.physio_id and p.role = 'physio'
  where a.patient_id = new.patient_id
  order by a.created_at desc
  limit 1;
  if not new.needs_review then new.frames := null; end if;
  return new;
end;
$$;

-- 6. Storage policy for private exercise video access.
drop policy if exists "exercise videos: patient or selected physio reads" on storage.objects;
drop policy if exists "exercise videos: patient or assigned physio reads" on storage.objects;
create policy "exercise videos: patient or selected physio reads" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'exercise video'
    and (
      exists (
        select 1 from public.exercise_sessions s
        where s.id::text = (storage.foldername(name))[1] and s.patient_id = auth.uid()
      )
      or exists (
        select 1 from public.exercise_sessions s
        join public.physiotherapist_patient_assignments a
          on a.patient_id = s.patient_id
        where s.id::text = (storage.foldername(name))[1] and a.physio_id = auth.uid()
      )
    )
  );
