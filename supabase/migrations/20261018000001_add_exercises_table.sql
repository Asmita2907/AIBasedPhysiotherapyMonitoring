-- Exercises catalog
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null,
  target_body_area text not null,
  starting_position text not null,
  instructions text[] not null,
  required_landmarks text[] not null,
  evaluation_config jsonb not null,
  safety_instructions text[] not null,
  media_reference text,
  difficulty_level text check (difficulty_level in ('beginner', 'intermediate', 'advanced')),
  estimated_duration_minutes int,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Index for faster lookups
create index exercises_active_idx on public.exercises(active) where active;
create index exercises_difficulty_idx on public.exercises(difficulty_level);

-- Row level security
alter table public.exercises enable row level security;

-- Authenticated users can read active exercises
create policy "exercises: authenticated users can read active exercises"
  on public.exercises for select
  to authenticated
  using (active = true);

-- Only admins can insert/update/delete exercises (for now, allow authenticated)
create policy "exercises: authenticated users can insert"
  on public.exercises for insert
  to authenticated
  with check (true);

create policy "exercises: authenticated users can update"
  on public.exercises for update
  to authenticated
  using (true)
  with check (true);

-- Only admins can delete (for now, allow authenticated)
create policy "exercises: authenticated users can delete"
  on public.exercises for delete
  to authenticated
  using (true);
