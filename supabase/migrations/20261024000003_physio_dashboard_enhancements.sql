-- Migration: Physiotherapist Dashboard Enhancements
-- Adds policies allowing physiotherapists to view their assigned patients' full sessions, repetitions, and patient profiles.

-- 1. Patient profiles policy for assigned physiotherapists
drop policy if exists "patient_profiles: physios can read assigned patients" on public.patient_profiles;
create policy "patient_profiles: physios can read assigned patients"
  on public.patient_profiles for select
  to authenticated
  using (
    user_id = auth.uid()
    or (
      public.is_physio()
      and exists (
        select 1 from public.physiotherapist_patient_assignments a
        where a.physio_id = auth.uid() and a.patient_id = public.patient_profiles.user_id
      )
    )
  );

-- 2. Reps policy: allow assigned physiotherapists to view all repetitions for their assigned patients
drop policy if exists "reps: physio reads assigned patient reps" on public.reps;
create policy "reps: physio reads assigned patient reps"
  on public.reps for select
  to authenticated
  using (
    patient_id = auth.uid()
    or (
      public.is_physio()
      and (
        assigned_physio_id = auth.uid()
        or exists (
          select 1 from public.physiotherapist_patient_assignments a
          where a.physio_id = auth.uid() and a.patient_id = reps.patient_id
        )
      )
    )
  );

-- 3. Exercise sessions policy: allow assigned physiotherapists to read sessions of assigned patients
drop policy if exists "sessions: physio reads assigned patient sessions" on public.exercise_sessions;
create policy "sessions: physio reads assigned patient sessions"
  on public.exercise_sessions for select
  to authenticated
  using (
    patient_id = auth.uid()
    or (
      public.is_physio()
      and exists (
        select 1 from public.physiotherapist_patient_assignments a
        where a.physio_id = auth.uid() and a.patient_id = exercise_sessions.patient_id
      )
    )
  );

-- 4. Reviews policy: allow physiotherapists to insert and update reviews for reps of their assigned patients
drop policy if exists "reviews: physio can insert" on public.reviews;
create policy "reviews: physio can insert"
  on public.reviews for insert
  to authenticated
  with check (
    public.is_physio()
    and exists (
      select 1 from public.reps r
      left join public.physiotherapist_patient_assignments a on a.patient_id = r.patient_id
      where r.id = reviews.rep_id
        and (r.assigned_physio_id = auth.uid() or a.physio_id = auth.uid())
    )
  );
