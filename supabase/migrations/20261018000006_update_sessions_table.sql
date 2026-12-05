-- Update exercise_sessions to reference exercises table and add video storage
alter table public.exercise_sessions
  add column exercise_id uuid references public.exercises(id) on delete set null,
  add column video_storage_path text;

-- Create index for exercise_id
create index exercise_sessions_exercise_idx on public.exercise_sessions(exercise_id);

-- Update RLS policies to allow reading exercise_id
-- The existing policies should still work, but let's make sure
drop policy if exists "sessions: patient reads own, physio reads all" on public.exercise_sessions;
create policy "sessions: patient reads own, physio reads all"
  on public.exercise_sessions for select
  to authenticated
  using (patient_id = auth.uid() or public.is_physio());
