-- Patient selected exercises
create table public.patient_selected_exercises (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  selection_source text not null check (selection_source in ('registration', 'physio_assigned', 'self_selected')),
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  unique(patient_id, exercise_id)
);

-- Indexes for faster lookups
create index patient_exercises_patient_idx on public.patient_selected_exercises(patient_id, status);
create index patient_exercises_exercise_idx on public.patient_selected_exercises(exercise_id);

-- Row level security
alter table public.patient_selected_exercises enable row level security;

-- Patients can read and insert their own selected exercises
create policy "patient_exercises: patients can read own"
  on public.patient_selected_exercises for select
  to authenticated
  using (patient_id = auth.uid());

create policy "patient_exercises: patients can insert own"
  on public.patient_selected_exercises for insert
  to authenticated
  with check (patient_id = auth.uid());

create policy "patient_exercises: patients can update own"
  on public.patient_selected_exercises for update
  to authenticated
  using (patient_id = auth.uid())
  with check (patient_id = auth.uid());

-- Physiotherapists can read exercises of their assigned patients
create policy "patient_exercises: physios can read assigned patients"
  on public.patient_selected_exercises for select
  to authenticated
  using (
    public.is_physio()
    and exists (
      select 1 from public.physiotherapist_patient_assignments
      where physiotherapist_id = auth.uid()
        and patient_id = public.patient_selected_exercises.patient_id
        and assignment_status = 'active'
    )
  );
