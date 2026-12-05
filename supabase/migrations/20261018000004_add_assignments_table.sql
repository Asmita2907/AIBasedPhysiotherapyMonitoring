-- Patient-physiotherapist assignments
create table public.physiotherapist_patient_assignments (
  id uuid primary key default gen_random_uuid(),
  physiotherapist_id uuid not null references public.profiles(id) on delete cascade,
  patient_id uuid not null references public.profiles(id) on delete cascade,
  assignment_status text not null default 'active' check (assignment_status in ('active', 'inactive')),
  assigned_at timestamptz not null default now(),
  assigned_by uuid references public.profiles(id),
  unique(physiotherapist_id, patient_id)
);

-- Indexes for faster lookups
create index assignments_physio_idx on public.physiotherapist_patient_assignments(physiotherapist_id, assignment_status);
create index assignments_patient_idx on public.physiotherapist_patient_assignments(patient_id, assignment_status);

-- Row level security
alter table public.physiotherapist_patient_assignments enable row level security;

-- Physiotherapists can read their own assignments
create policy "assignments: physios can read own assignments"
  on public.physiotherapist_patient_assignments for select
  to authenticated
  using (physiotherapist_id = auth.uid());

-- Patients can read their own assignments
create policy "assignments: patients can read own assignments"
  on public.physiotherapist_patient_assignments for select
  to authenticated
  using (patient_id = auth.uid());

-- Admins can insert assignments (for now, allow authenticated users)
create policy "assignments: authenticated can insert"
  on public.physiotherapist_patient_assignments for insert
  to authenticated
  with check (true);

-- Physiotherapists can update their own assignments
create policy "assignments: physios can update own assignments"
  on public.physiotherapist_patient_assignments for update
  to authenticated
  using (physiotherapist_id = auth.uid())
  with check (physiotherapist_id = auth.uid());
