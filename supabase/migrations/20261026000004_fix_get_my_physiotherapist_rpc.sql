-- Migration: Define public.get_my_physiotherapist RPC function and reconcile schema compatibility
-- Resolves PostgREST PGRST202 error: "Could not find the function public.get_my_physiotherapist without parameters in the schema cache"

-- 1. Ensure public.physiotherapist_patient_assignments has all required columns across schema variants
do $$
begin
  -- Ensure physio_id column exists
  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'physiotherapist_patient_assignments' and column_name = 'physio_id'
  ) then
    if exists (
      select 1 from information_schema.columns 
      where table_schema = 'public' and table_name = 'physiotherapist_patient_assignments' and column_name = 'physiotherapist_id'
    ) then
      alter table public.physiotherapist_patient_assignments add column physio_id uuid references public.profiles(id);
      update public.physiotherapist_patient_assignments set physio_id = physiotherapist_id;
    else
      alter table public.physiotherapist_patient_assignments add column physio_id uuid references public.profiles(id);
    end if;
  end if;

  -- Ensure physiotherapist_id column exists for backwards compatibility
  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'physiotherapist_patient_assignments' and column_name = 'physiotherapist_id'
  ) then
    if exists (
      select 1 from information_schema.columns 
      where table_schema = 'public' and table_name = 'physiotherapist_patient_assignments' and column_name = 'physio_id'
    ) then
      alter table public.physiotherapist_patient_assignments add column physiotherapist_id uuid references public.profiles(id);
      update public.physiotherapist_patient_assignments set physiotherapist_id = physio_id;
    else
      alter table public.physiotherapist_patient_assignments add column physiotherapist_id uuid references public.profiles(id);
    end if;
  end if;

  -- Ensure assignment_status column exists
  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'physiotherapist_patient_assignments' and column_name = 'assignment_status'
  ) then
    alter table public.physiotherapist_patient_assignments add column assignment_status text not null default 'active';
  end if;

  -- Ensure created_at / assigned_at columns exist
  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'physiotherapist_patient_assignments' and column_name = 'created_at'
  ) then
    alter table public.physiotherapist_patient_assignments add column created_at timestamptz not null default now();
  end if;

  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'physiotherapist_patient_assignments' and column_name = 'assigned_at'
  ) then
    alter table public.physiotherapist_patient_assignments add column assigned_at timestamptz not null default now();
  end if;
end $$;

-- 2. Ensure public.physiotherapist_profiles column compatibility
do $$
begin
  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'physiotherapist_profiles' and column_name = 'qualification'
  ) then
    alter table public.physiotherapist_profiles add column qualification text;
    if exists (
      select 1 from information_schema.columns 
      where table_schema = 'public' and table_name = 'physiotherapist_profiles' and column_name = 'degree'
    ) then
      update public.physiotherapist_profiles set qualification = degree where qualification is null;
    end if;
  end if;

  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'physiotherapist_profiles' and column_name = 'degree'
  ) then
    alter table public.physiotherapist_profiles add column degree text;
    if exists (
      select 1 from information_schema.columns 
      where table_schema = 'public' and table_name = 'physiotherapist_profiles' and column_name = 'qualification'
    ) then
      update public.physiotherapist_profiles set degree = qualification where degree is null;
    end if;
  end if;

  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'physiotherapist_profiles' and column_name = 'professional_registration'
  ) then
    alter table public.physiotherapist_profiles add column professional_registration text;
    if exists (
      select 1 from information_schema.columns 
      where table_schema = 'public' and table_name = 'physiotherapist_profiles' and column_name = 'registration_number'
    ) then
      update public.physiotherapist_profiles set professional_registration = registration_number where professional_registration is null;
    end if;
  end if;

  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'physiotherapist_profiles' and column_name = 'registration_number'
  ) then
    alter table public.physiotherapist_profiles add column registration_number text;
    if exists (
      select 1 from information_schema.columns 
      where table_schema = 'public' and table_name = 'physiotherapist_profiles' and column_name = 'professional_registration'
    ) then
      update public.physiotherapist_profiles set registration_number = professional_registration where registration_number is null;
    end if;
  end if;

  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'physiotherapist_profiles' and column_name = 'biography'
  ) then
    alter table public.physiotherapist_profiles add column biography text;
  end if;
end $$;

-- 3. Drop existing public.get_my_physiotherapist function to avoid signature/return type conflicts
drop function if exists public.get_my_physiotherapist();

-- 4. Create public.get_my_physiotherapist() RPC function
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
    coalesce(pp.qualification, pp.degree, 'Physiotherapist'::text) as qualification,
    coalesce(pp.specialization, 'General Physiotherapy'::text) as specialization,
    coalesce(pp.experience_years, 0) as experience_years,
    pp.biography,
    coalesce(pp.professional_registration, pp.registration_number) as professional_registration,
    coalesce(a.assignment_status, 'active'::text) as assignment_status
  from public.physiotherapist_patient_assignments a
  join public.profiles p on p.id = coalesce(a.physio_id, a.physiotherapist_id) and p.role = 'physio'
  left join public.physiotherapist_profiles pp on pp.user_id = p.id
  where a.patient_id = auth.uid()
    and coalesce(a.assignment_status, 'active') in ('active', 'assigned')
  order by coalesce(a.created_at, a.assigned_at, now()) desc
  limit 1;
end;
$$;

-- 5. Grant execute permissions
revoke all on function public.get_my_physiotherapist() from public, anon;
grant execute on function public.get_my_physiotherapist() to authenticated;

-- 6. Reload schema cache for PostgREST
notify pgrst, 'reload schema';
