-- Physiotherapist profiles
create table public.physiotherapist_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  qualification text not null,
  specialization text not null,
  experience_years int not null,
  biography text,
  professional_registration text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Row level security
alter table public.physiotherapist_profiles enable row level security;

-- Physiotherapists can read and update their own profile
create policy "physio_profiles: physios can read own profile"
  on public.physiotherapist_profiles for select
  to authenticated
  using (user_id = auth.uid());

create policy "physio_profiles: physios can update own profile"
  on public.physiotherapist_profiles for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Patients can read profiles of their assigned physiotherapists
create policy "physio_profiles: patients can read assigned physio"
  on public.physiotherapist_profiles for select
  to authenticated
  using (
    exists (
      select 1 from public.physiotherapist_patient_assignments
      where patient_id = auth.uid()
        and physiotherapist_id = public.physiotherapist_profiles.user_id
        and assignment_status = 'active'
    )
  );

-- Physiotherapists can insert their own profile
create policy "physio_profiles: physios can insert own profile"
  on public.physiotherapist_profiles for insert
  to authenticated
  with check (user_id = auth.uid() and public.is_physio());
