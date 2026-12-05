-- Selected physiotherapist workflow: public directory, assignment at signup, and scoped reviews.
-- Apply after all existing migrations.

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
  select p.id, p.full_name, p.email, pp.qualification, pp.specialization,
         pp.experience_years, pp.biography, pp.professional_registration
  from public.profiles p
  join public.physiotherapist_profiles pp on pp.user_id = p.id
  where p.role = 'physio'
  order by p.full_name;
$$;
grant execute on function public.list_available_physiotherapists() to anon, authenticated;

-- Patients can see their selected therapist's public profile.
drop policy if exists "profiles: patient reads assigned physio" on public.profiles;
create policy "profiles: patient reads assigned physio" on public.profiles
  for select to authenticated
  using (
    exists (
      select 1 from public.physiotherapist_patient_assignments a
      where a.patient_id = auth.uid() and a.physiotherapist_id = profiles.id
        and a.assignment_status = 'active'
    )
  );

-- Patients can only create an assignment to a real physiotherapist. Signup trigger below
-- is SECURITY DEFINER so this relationship is created atomically with profile creation.
drop policy if exists "assignments: authenticated can insert" on public.physiotherapist_patient_assignments;
create policy "assignments: patient selects own physio" on public.physiotherapist_patient_assignments
  for insert to authenticated
  with check (
    patient_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = physiotherapist_id and p.role = 'physio')
  );

-- Route each patient's reps to their selected physiotherapist. Keep the AI flag as-is:
-- only low-confidence/flagged reps enter the manual review queue.
create or replace function public.prepare_rep()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.review_status := case when new.needs_review then 'pending' else 'not_required' end;
  select a.physiotherapist_id into new.assigned_physio_id
  from public.physiotherapist_patient_assignments a
  join public.profiles p on p.id = a.physiotherapist_id and p.role = 'physio'
  where a.patient_id = new.patient_id and a.assignment_status = 'active'
  order by a.assigned_at desc
  limit 1;
  if not new.needs_review then new.frames := null; end if;
  return new;
end;
$$;

-- Physios see only flagged reps assigned to them; patients still see their own records.
drop policy if exists "reps: patient reads own, physio reads flagged" on public.reps;
create policy "reps: patient reads own, physio reads assigned flagged" on public.reps
  for select to authenticated
  using (patient_id = auth.uid() or (public.is_physio() and needs_review and assigned_physio_id = auth.uid()));

-- A review must be written by the assigned physiotherapist.
drop policy if exists "reviews: physio reviews flagged reps" on public.reviews;
create policy "reviews: assigned physio reviews flagged reps" on public.reviews
  for insert to authenticated
  with check (
    public.is_physio() and physio_id = auth.uid()
    and exists (
      select 1 from public.reps r
      where r.id = rep_id and r.needs_review and r.assigned_physio_id = auth.uid()
    )
  );

-- Persist the chosen physiotherapist when a patient registers.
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
  movement_values text[];
  years_experience integer;
  selected_physio uuid;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'patient');
  if requested_role not in ('patient', 'physio') then requested_role := 'patient'; end if;

  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''), requested_role::public.user_role)
  on conflict (id) do update set email = excluded.email, full_name = excluded.full_name, role = excluded.role;

  patient_details := new.raw_user_meta_data -> 'patient_details';
  physio_details := new.raw_user_meta_data -> 'physio_details';

  if requested_role = 'patient' and patient_details is not null then
    movement_values := case
      when jsonb_typeof(patient_details -> 'movementLimitations') = 'array'
        then array(select jsonb_array_elements_text(patient_details -> 'movementLimitations'))
      when nullif(patient_details ->> 'movementLimitations', '') is not null
        then array(patient_details ->> 'movementLimitations')
      else '{}'::text[]
    end;
    insert into public.patient_profiles (user_id, injury_or_pain_location, injury_or_pain_type, description, duration, movement_limitations)
    values (new.id, coalesce(patient_details ->> 'injuryLocation', 'Not specified'),
      coalesce(patient_details ->> 'injuryType', 'Not specified'), coalesce(patient_details ->> 'description', ''),
      coalesce(patient_details ->> 'duration', 'Not specified'), movement_values)
    on conflict (user_id) do update set injury_or_pain_location=excluded.injury_or_pain_location,
      injury_or_pain_type=excluded.injury_or_pain_type, description=excluded.description, duration=excluded.duration,
      movement_limitations=excluded.movement_limitations, updated_at=now();

    begin
      selected_physio := nullif(patient_details ->> 'selectedPhysioId', '')::uuid;
    exception when invalid_text_representation then selected_physio := null;
    end;
    if selected_physio is not null and exists (
      select 1 from public.profiles p join public.physiotherapist_profiles pp on pp.user_id=p.id
      where p.id=selected_physio and p.role='physio'
    ) then
      insert into public.physiotherapist_patient_assignments (physiotherapist_id, patient_id, assignment_status, assigned_by)
      values (selected_physio, new.id, 'active', new.id)
      on conflict (physiotherapist_id, patient_id) do update set assignment_status='active';
    end if;
  elsif requested_role = 'physio' and physio_details is not null then
    begin
      years_experience := greatest(0, coalesce(nullif(physio_details ->> 'experienceYears', '')::integer, 0));
    exception when invalid_text_representation then years_experience := 0;
    end;
    insert into public.physiotherapist_profiles (user_id, qualification, specialization, experience_years, biography, professional_registration)
    values (new.id, coalesce(physio_details ->> 'qualification', 'Not specified'),
      coalesce(physio_details ->> 'specialization', 'Not specified'), years_experience,
      nullif(physio_details ->> 'biography', ''), nullif(physio_details ->> 'registration', ''))
    on conflict (user_id) do update set qualification=excluded.qualification, specialization=excluded.specialization,
      experience_years=excluded.experience_years, biography=excluded.biography,
      professional_registration=excluded.professional_registration, updated_at=now();
  end if;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Permit the selected physiotherapist to access a patient's optional private recording
-- even when the session has no flagged rep; the patient can always access their own.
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
          on a.patient_id = s.patient_id and a.assignment_status = 'active'
        where s.id::text = (storage.foldername(name))[1] and a.physiotherapist_id = auth.uid()
      )
    )
  );
