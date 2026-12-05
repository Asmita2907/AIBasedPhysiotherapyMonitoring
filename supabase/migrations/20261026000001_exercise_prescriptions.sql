-- Exercise Prescriptions for Assigned Patients
create table if not exists public.patient_exercise_prescriptions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  physio_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id text not null,
  target_reps int not null default 10,
  target_sets int not null default 3,
  frequency text not null default 'Once daily',
  notes text,
  status text not null default 'active' check (status in ('active', 'discontinued')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rx_patient_idx on public.patient_exercise_prescriptions(patient_id, status);
create index if not exists rx_physio_idx on public.patient_exercise_prescriptions(physio_id);

alter table public.patient_exercise_prescriptions enable row level security;

-- Patients can view their own prescriptions
drop policy if exists "prescriptions: patient reads own" on public.patient_exercise_prescriptions;
create policy "prescriptions: patient reads own"
  on public.patient_exercise_prescriptions for select
  to authenticated
  using (patient_id = auth.uid());

-- Assigned physiotherapists can view prescriptions of their assigned patients
drop policy if exists "prescriptions: physio reads assigned" on public.patient_exercise_prescriptions;
create policy "prescriptions: physio reads assigned"
  on public.patient_exercise_prescriptions for select
  to authenticated
  using (
    public.is_physio()
    and (physio_id = auth.uid() or public.is_assigned_physio_of(patient_id))
  );

-- Only assigned physiotherapists can insert prescriptions
drop policy if exists "prescriptions: assigned physio inserts" on public.patient_exercise_prescriptions;
create policy "prescriptions: assigned physio inserts"
  on public.patient_exercise_prescriptions for insert
  to authenticated
  with check (
    public.is_physio()
    and physio_id = auth.uid()
    and public.is_assigned_physio_of(patient_id)
  );

-- Only assigned physiotherapists can update prescriptions
drop policy if exists "prescriptions: assigned physio updates" on public.patient_exercise_prescriptions;
create policy "prescriptions: assigned physio updates"
  on public.patient_exercise_prescriptions for update
  to authenticated
  using (
    public.is_physio()
    and physio_id = auth.uid()
    and public.is_assigned_physio_of(patient_id)
  )
  with check (
    public.is_physio()
    and physio_id = auth.uid()
    and public.is_assigned_physio_of(patient_id)
  );
