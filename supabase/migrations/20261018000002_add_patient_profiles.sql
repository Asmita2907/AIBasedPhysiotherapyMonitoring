-- Patient profiles (injury information)
create table public.patient_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  injury_or_pain_location text not null,
  injury_or_pain_type text not null,
  description text not null,
  duration text not null,
  movement_limitations text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Row level security
alter table public.patient_profiles enable row level security;

-- Patients can read and update their own profile
create policy "patient_profiles: patients can read own profile"
  on public.patient_profiles for select
  to authenticated
  using (user_id = auth.uid());

create policy "patient_profiles: patients can update own profile"
  on public.patient_profiles for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Physiotherapists can read profiles of their assigned patients
create policy "patient_profiles: physios can read assigned patients"
  on public.patient_profiles for select
  to authenticated
  using (
    public.is_physio()
    and exists (
      select 1 from public.physiotherapist_patient_assignments
      where physiotherapist_id = auth.uid()
        and patient_id = public.patient_profiles.user_id
        and assignment_status = 'active'
    )
  );

-- Patients can insert their own profile
create policy "patient_profiles: patients can insert own profile"
  on public.patient_profiles for insert
  to authenticated
  with check (user_id = auth.uid());
