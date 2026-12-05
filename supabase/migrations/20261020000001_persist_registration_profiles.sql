-- Persist registration metadata atomically when a Supabase Auth user is created.
-- Apply this migration after the initial schema and patient/physiotherapist profile migrations.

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
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'patient');
  if requested_role not in ('patient', 'physio') then
    requested_role := 'patient';
  end if;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    requested_role::public.user_role
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = excluded.full_name,
    role = excluded.role;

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

    insert into public.patient_profiles (
      user_id, injury_or_pain_location, injury_or_pain_type, description, duration, movement_limitations
    ) values (
      new.id,
      coalesce(patient_details ->> 'injuryLocation', 'Not specified'),
      coalesce(patient_details ->> 'injuryType', 'Not specified'),
      coalesce(patient_details ->> 'description', ''),
      coalesce(patient_details ->> 'duration', 'Not specified'),
      movement_values
    )
    on conflict (user_id) do update set
      injury_or_pain_location = excluded.injury_or_pain_location,
      injury_or_pain_type = excluded.injury_or_pain_type,
      description = excluded.description,
      duration = excluded.duration,
      movement_limitations = excluded.movement_limitations,
      updated_at = now();
  elsif requested_role = 'physio' and physio_details is not null then
    begin
      years_experience := greatest(0, coalesce(nullif(physio_details ->> 'experienceYears', '')::integer, 0));
    exception when invalid_text_representation then
      years_experience := 0;
    end;

    insert into public.physiotherapist_profiles (
      user_id, qualification, specialization, experience_years, biography, professional_registration
    ) values (
      new.id,
      coalesce(physio_details ->> 'qualification', 'Not specified'),
      coalesce(physio_details ->> 'specialization', 'Not specified'),
      years_experience,
      nullif(physio_details ->> 'biography', ''),
      nullif(physio_details ->> 'registration', '')
    )
    on conflict (user_id) do update set
      qualification = excluded.qualification,
      specialization = excluded.specialization,
      experience_years = excluded.experience_years,
      biography = excluded.biography,
      professional_registration = excluded.professional_registration,
      updated_at = now();
  end if;

  return new;
end;
$$;

-- Recreate the trigger in case a previous partial setup left it absent.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
