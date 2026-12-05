-- Keep optional exercise recordings private and link them to the owning session.
-- Apply this migration to the hosted Supabase project before testing uploads.

alter table public.exercise_sessions
  add column if not exists video_storage_path text;

drop policy if exists "sessions: patient updates own video path" on public.exercise_sessions;
create policy "sessions: patient updates own video path"
  on public.exercise_sessions
  for update
  to authenticated
  using (patient_id = auth.uid())
  with check (patient_id = auth.uid());

-- The bucket must already exist and remain private.
-- Object names use: <exercise_sessions.id>/<filename>
drop policy if exists "exercise videos: patient uploads own session" on storage.objects;
create policy "exercise videos: patient uploads own session"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'exercise video'
    and exists (
      select 1
      from public.exercise_sessions s
      where s.id::text = (storage.foldername(name))[1]
        and s.patient_id = auth.uid()
    )
  );

drop policy if exists "exercise videos: patient or assigned physio reads" on storage.objects;
create policy "exercise videos: patient or assigned physio reads"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'exercise video'
    and (
      exists (
        select 1
        from public.exercise_sessions s
        where s.id::text = (storage.foldername(name))[1]
          and s.patient_id = auth.uid()
      )
      or exists (
        select 1
        from public.reps r
        where r.session_id::text = (storage.foldername(name))[1]
          and r.assigned_physio_id = auth.uid()
          and r.needs_review = true
      )
    )
  );

drop policy if exists "exercise videos: patient deletes own session" on storage.objects;
create policy "exercise videos: patient deletes own session"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'exercise video'
    and exists (
      select 1
      from public.exercise_sessions s
      where s.id::text = (storage.foldername(name))[1]
        and s.patient_id = auth.uid()
    )
  );
