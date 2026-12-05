-- Align assignment column names, RLS, and review persistence for the
-- physiotherapist dashboard. Additive only: existing assignment and review
-- rows are preserved.

-- 1. Canonical assignment column is physiotherapist_id (original schema).
--    Some later migrations referenced physio_id / created_at; if a live
--    database only has those names, rename them back to the canonical ones.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'physiotherapist_patient_assignments'
      and column_name = 'physiotherapist_id'
  ) and exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'physiotherapist_patient_assignments'
      and column_name = 'physio_id'
  ) then
    alter table public.physiotherapist_patient_assignments rename column physio_id to physiotherapist_id;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'physiotherapist_patient_assignments'
      and column_name = 'assigned_at'
  ) and exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'physiotherapist_patient_assignments'
      and column_name = 'created_at'
  ) then
    alter table public.physiotherapist_patient_assignments rename column created_at to assigned_at;
  end if;
end
$$;

-- 2. Shared authorization helper used by RLS policies.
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
      and a.physiotherapist_id = auth.uid()
      and a.assignment_status = 'active'
  );
$$;

-- 3. Recreate assignment RLS with the canonical column.
alter table public.physiotherapist_patient_assignments enable row level security;

drop policy if exists "assignments: physios can read own assignments" on public.physiotherapist_patient_assignments;
drop policy if exists "assignments: patients can read own assignments" on public.physiotherapist_patient_assignments;
drop policy if exists "assignments: patient selects own physio" on public.physiotherapist_patient_assignments;
drop policy if exists "assignments: authenticated can insert" on public.physiotherapist_patient_assignments;
drop policy if exists "assignments: physios can update own assignments" on public.physiotherapist_patient_assignments;

create policy "assignments: physios can read own assignments"
  on public.physiotherapist_patient_assignments for select
  to authenticated
  using (physiotherapist_id = auth.uid());

create policy "assignments: patients can read own assignments"
  on public.physiotherapist_patient_assignments for select
  to authenticated
  using (patient_id = auth.uid());

create policy "assignments: patient selects own physio"
  on public.physiotherapist_patient_assignments for insert
  to authenticated
  with check (
    patient_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = physiotherapist_id and p.role = 'physio')
  );

create policy "assignments: physios can update own assignments"
  on public.physiotherapist_patient_assignments for update
  to authenticated
  using (physiotherapist_id = auth.uid())
  with check (physiotherapist_id = auth.uid());

-- 4. Profiles: patients see themselves and their therapist; physios see
--    themselves and assigned patients only.
drop policy if exists "profiles: read own or as physio" on public.profiles;
drop policy if exists "profiles: patient reads assigned physio" on public.profiles;
create policy "profiles: read own, assigned, or assigned patients"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_assigned_physio_of(id)
    or exists (
      select 1 from public.physiotherapist_patient_assignments a
      where a.patient_id = auth.uid()
        and a.physiotherapist_id = profiles.id
        and a.assignment_status = 'active'
    )
  );

-- 5. Patient clinical profiles for the assigned physiotherapist.
drop policy if exists "patient_profiles: physios can read assigned patients" on public.patient_profiles;
create policy "patient_profiles: physios can read assigned patients"
  on public.patient_profiles for select
  to authenticated
  using (user_id = auth.uid() or public.is_assigned_physio_of(user_id));

drop policy if exists "physio_profiles: patients can read assigned physio" on public.physiotherapist_profiles;
create policy "physio_profiles: patients can read assigned physio"
  on public.physiotherapist_profiles for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.physiotherapist_patient_assignments a
      where a.patient_id = auth.uid()
        and a.physiotherapist_id = physiotherapist_profiles.user_id
        and a.assignment_status = 'active'
    )
  );

-- 6. Sessions and reps: assigned physiotherapist only (drop "physio reads all").
drop policy if exists "sessions: patient reads own, physio reads all" on public.exercise_sessions;
drop policy if exists "sessions: physio reads assigned patient sessions" on public.exercise_sessions;
create policy "sessions: patient or assigned physio reads"
  on public.exercise_sessions for select
  to authenticated
  using (patient_id = auth.uid() or public.is_assigned_physio_of(patient_id));

drop policy if exists "reps: patient reads own, physio reads flagged" on public.reps;
drop policy if exists "reps: patient reads own, physio reads assigned flagged" on public.reps;
drop policy if exists "reps: physio reads assigned patient reps" on public.reps;
create policy "reps: patient or assigned physio reads"
  on public.reps for select
  to authenticated
  using (patient_id = auth.uid() or public.is_assigned_physio_of(patient_id));

-- Allow the assigned physiotherapist to persist review_status. AI fields are
-- locked by protect_rep_ai_fields() below.
drop policy if exists "reps: assigned physio can update review status" on public.reps;
create policy "reps: assigned physio can update review status"
  on public.reps for update
  to authenticated
  using (public.is_physio() and public.is_assigned_physio_of(patient_id))
  with check (public.is_physio() and public.is_assigned_physio_of(patient_id));

create or replace function public.protect_rep_ai_fields()
returns trigger
language plpgsql
as $$
begin
  new.is_correct := old.is_correct;
  new.confidence := old.confidence;
  new.feedback := old.feedback;
  new.metrics := old.metrics;
  new.needs_review := old.needs_review;
  new.frames := old.frames;
  new.patient_id := old.patient_id;
  new.session_id := old.session_id;
  new.rep_index := old.rep_index;
  return new;
end;
$$;

drop trigger if exists reps_protect_ai_fields on public.reps;
create trigger reps_protect_ai_fields
  before update on public.reps
  for each row execute function public.protect_rep_ai_fields();

-- 7. Reviews: assigned physiotherapist can insert/update; patients cannot modify.
drop policy if exists "reviews: patient reads own, physio reads all" on public.reviews;
drop policy if exists "reviews: physio reviews flagged reps" on public.reviews;
drop policy if exists "reviews: assigned physio reviews flagged reps" on public.reviews;
drop policy if exists "reviews: physio can insert" on public.reviews;

create policy "reviews: patient or assigned physio reads"
  on public.reviews for select
  to authenticated
  using (
    exists (
      select 1 from public.reps r
      where r.id = rep_id
        and (r.patient_id = auth.uid() or public.is_assigned_physio_of(r.patient_id))
    )
  );

create policy "reviews: assigned physio inserts"
  on public.reviews for insert
  to authenticated
  with check (
    public.is_physio()
    and physio_id = auth.uid()
    and exists (
      select 1 from public.reps r
      where r.id = rep_id
        and r.needs_review
        and public.is_assigned_physio_of(r.patient_id)
    )
  );

create policy "reviews: assigned physio updates own"
  on public.reviews for update
  to authenticated
  using (public.is_physio() and physio_id = auth.uid())
  with check (public.is_physio() and physio_id = auth.uid());

-- Keep the original trigger that marks a repetition reviewed after insert.
drop trigger if exists reviews_mark_rep on public.reviews;
create trigger reviews_mark_rep
  after insert on public.reviews
  for each row execute function public.mark_rep_reviewed();

create or replace function public.mark_rep_reviewed_on_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.reps set review_status = 'reviewed' where id = new.rep_id;
  return new;
end;
$$;

drop trigger if exists reviews_mark_rep_update on public.reviews;
create trigger reviews_mark_rep_update
  after update on public.reviews
  for each row execute function public.mark_rep_reviewed_on_update();

-- 8. Route new reps using the canonical assignment column.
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

-- 9. Patient lookup of their selected physiotherapist.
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
    coalesce(pp.qualification, 'Physiotherapist'::text) as qualification,
    coalesce(pp.specialization, 'General Physiotherapy'::text) as specialization,
    coalesce(pp.experience_years, 0) as experience_years,
    pp.biography,
    pp.professional_registration,
    a.assignment_status
  from public.physiotherapist_patient_assignments a
  join public.profiles p on p.id = a.physiotherapist_id and p.role = 'physio'
  left join public.physiotherapist_profiles pp on pp.user_id = p.id
  where a.patient_id = auth.uid()
    and a.assignment_status = 'active'
  order by a.assigned_at desc
  limit 1;
end;
$$;
grant execute on function public.get_my_physiotherapist() to authenticated;

-- 10. Private recordings: patient or assigned physiotherapist.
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
          on a.patient_id = s.patient_id and a.assignment_status = 'active'
        where s.id::text = (storage.foldername(name))[1] and a.physiotherapist_id = auth.uid()
      )
    )
  );
