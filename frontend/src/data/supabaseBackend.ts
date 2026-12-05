import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseClient } from './supabaseClient'
import type { DataBackend, NewRep, NewSession, Profile, QueueItem, AssignedSessionItem, RegistrationDetails, RepRecord, Role, SessionRecord, Verdict, PhysiotherapistDirectoryEntry, PatientSessionReview, PatientReviewRecord, AssignedPatient, PhysioDashboardStats, PatientProfileDetail, ExercisePrescription } from './types'
import { countCompletedReviews, countPendingReviews, isRepPendingReview, isRepReviewed, sessionReviewStatus } from './reviewStatus'

type AssignmentRow = { patient_id: string; assigned_at: string }

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))

function toSession(row?: Record<string, unknown> | null): SessionRecord {
  if (!row) {
    return {
      id: '',
      patient_id: '',
      exercise: 'bicep-curl',
      side: 'right',
      confidence_threshold: 0.6,
      started_at: new Date().toISOString(),
      ended_at: new Date().toISOString(),
      total_reps: 0,
      correct_reps: 0,
      flagged_reps: 0,
      avg_confidence: null,
      tips: [],
      video_storage_path: null,
    }
  }
  return {
    ...(row as unknown as SessionRecord),
    confidence_threshold: Number(row.confidence_threshold ?? 0.6),
    avg_confidence: num(row.avg_confidence),
  }
}

function toRep(row: Record<string, unknown>): RepRecord {
  const reviews = row.reviews as RepRecord['review'] | RepRecord['review'][] | undefined
  const review = Array.isArray(reviews) ? (reviews[0] ?? null) : (reviews ?? null)
  const { reviews: _omit, ...rest } = row
  void _omit
  return { ...(rest as unknown as RepRecord), confidence: Number(row.confidence), review }
}

export class SupabaseBackend implements DataBackend {
  readonly mode = 'supabase' as const
  private client: SupabaseClient
  private assignmentCache: { physioId: string; timestamp: number; rows: AssignmentRow[] } | null = null
  private assignmentPromise: Promise<AssignmentRow[]> | null = null

  constructor(url: string, anonKey: string, private apiUrl?: string, client?: SupabaseClient) {
    this.client = client ?? getSupabaseClient(url, anonKey)
  }

  private async requirePhysio(): Promise<Profile> {
    const profile = await this.getCurrentProfile()
    if (!profile || profile.role !== 'physio') {
      throw new Error('Only physiotherapists can access this resource.')
    }
    return profile
  }

  private async fetchPatientAssignment(patientId: string): Promise<{ physiotherapist_id: string } | null> {
    const columnSets = ['physio_id', 'physiotherapist_id'] as const
    let lastMessage = ''
    for (const column of columnSets) {
      const { data, error } = await this.client
        .from('physiotherapist_patient_assignments')
        .select(column)
        .eq('patient_id', patientId)
        .limit(1)
        .maybeSingle()
      if (error) {
        lastMessage = error.message
        continue
      }
      const value = data ? (data as Record<string, unknown>)[column] : null
      if (typeof value === 'string' && value) return { physiotherapist_id: value }
      return null
    }
    if (lastMessage) throw new Error(`Could not load assigned physiotherapist: ${lastMessage}`)
    return null
  }

  private async listActiveAssignmentRows(physioId: string): Promise<AssignmentRow[]> {
    const now = Date.now()
    if (this.assignmentCache && this.assignmentCache.physioId === physioId && now - this.assignmentCache.timestamp < 10000) {
      return this.assignmentCache.rows
    }
    if (this.assignmentPromise) {
      return this.assignmentPromise
    }

    this.assignmentPromise = (async () => {
      const assignmentMap = new Map<string, string>()

      // 1. Query assignments table using actual live schema (physio_id, patient_id, created_at)
      try {
        const { data: assignData, error: assignError } = await this.client
          .from('physiotherapist_patient_assignments')
          .select('patient_id, created_at')
          .eq('physio_id', physioId)
          .order('created_at', { ascending: false })

        if (!assignError && assignData) {
          for (const raw of assignData) {
            const pid = raw.patient_id as string
            if (pid && !assignmentMap.has(pid)) {
              assignmentMap.set(pid, (raw.created_at as string) || new Date().toISOString())
            }
          }
        } else if (assignError) {
          console.warn('Assignment query by physio_id:', assignError.message)
        }
      } catch (err) {
        console.warn('Assignment table query notice:', err)
      }

      // 2. Discover assigned patients from repetitions assigned to this physio
      try {
        const { data: reps } = await this.client
          .from('reps')
          .select('patient_id, created_at')
          .eq('assigned_physio_id', physioId)
          .order('created_at', { ascending: true })

        if (reps) {
          for (const r of reps) {
            const pid = r.patient_id as string
            if (pid && !assignmentMap.has(pid)) {
              assignmentMap.set(pid, (r.created_at as string) || new Date().toISOString())
            }
          }
        }
      } catch {
        // ignore
      }

      // 3. Discover assigned patients from reviews authored by this physio
      try {
        const { data: revs } = await this.client
          .from('reviews')
          .select('created_at, reps(patient_id)')
          .eq('physio_id', physioId)

        if (revs) {
          for (const rev of revs) {
            const pid = (rev.reps as { patient_id?: string } | null)?.patient_id
            if (pid && !assignmentMap.has(pid)) {
              assignmentMap.set(pid, (rev.created_at as string) || new Date().toISOString())
            }
          }
        }
      } catch {
        // ignore
      }

      const rows = Array.from(assignmentMap.entries()).map(([patient_id, assigned_at]) => ({
        patient_id,
        assigned_at,
      }))

      this.assignmentCache = { physioId, timestamp: Date.now(), rows }
      this.assignmentPromise = null
      return rows
    })()

    return this.assignmentPromise
  }

  private async loadProfilesById(ids: string[]): Promise<Map<string, Profile>> {
    if (!ids.length) return new Map()
    const map = new Map<string, Profile>()

    // 1. Primary query: directly fetch from profiles table
    try {
      const { data, error } = await this.client
        .from('profiles')
        .select('id, email, full_name, role')
        .in('id', ids)

      if (error) {
        console.error('Failed to query profiles table for assigned patients:', error.message, error)
      } else if (data) {
        for (const p of data) {
          const profileRow = p as Record<string, unknown>
          const rawName = typeof profileRow.full_name === 'string' ? profileRow.full_name.trim() : ''
          const email = typeof profileRow.email === 'string' ? profileRow.email.trim() : null
          const resolvedName = (rawName && !rawName.toLowerCase().startsWith('patient ('))
            ? rawName
            : (email || 'Name not provided')

          if (rawName || email) {
            map.set(p.id as string, {
              id: p.id as string,
              email,
              full_name: resolvedName,
              role: (p.role as Role) || 'patient',
            })
          }
        }
      }
    } catch (err) {
      console.error('Exception querying profiles table:', err)
    }

    // 2. Secondary fallback: use secure RPC get_assigned_patient_profiles for any missing IDs
    const missingIds = ids.filter((id) => !map.has(id))
    if (missingIds.length > 0) {
      try {
        const { data: rpcProfiles, error: rpcError } = await this.client
          .rpc('get_assigned_patient_profiles')

        if (!rpcError && Array.isArray(rpcProfiles)) {
          for (const item of rpcProfiles) {
            const p = item as Record<string, unknown>
            const pid = p.id as string
            if (pid && missingIds.includes(pid)) {
              const rawName = typeof p.full_name === 'string' ? p.full_name.trim() : ''
              const email = typeof p.email === 'string' ? p.email.trim() : null
              const resolvedName = (rawName && !rawName.toLowerCase().startsWith('patient ('))
                ? rawName
                : (email || 'Name not provided')

              map.set(pid, {
                id: pid,
                email,
                full_name: resolvedName,
                role: 'patient',
              })
            }
          }
        } else if (rpcError) {
          console.warn('RPC get_assigned_patient_profiles notice:', rpcError.message)
        }
      } catch (err) {
        console.warn('Exception calling get_assigned_patient_profiles:', err)
      }
    }

    for (const id of ids) {
      if (!map.has(id)) {
        map.set(id, this.placeholderPatient(id))
      }
    }

    return map
  }

  private placeholderPatient(id: string): Profile {
    return {
      id,
      email: null,
      full_name: 'Name not provided',
      role: 'patient',
    }
  }

  private normalizeLimitations(value: unknown): string[] | undefined {
    if (Array.isArray(value)) return value.map(String)
    if (typeof value === 'string' && value.trim()) return [value]
    return undefined
  }

  async listAvailablePhysiotherapists(): Promise<PhysiotherapistDirectoryEntry[]> {
    const { data, error } = await this.client.rpc('list_available_physiotherapists')
    if (error) throw new Error(`Could not load physiotherapists: ${error.message}. Apply the selected-physiotherapist migration in Supabase.`)
    return (data ?? []) as PhysiotherapistDirectoryEntry[]
  }

  
  async getMyPhysiotherapist(): Promise<PhysiotherapistDirectoryEntry | null> {
    const { data: authData, error: authError } = await this.client.auth.getUser()
    if (authError) throw authError

    const user = authData.user
    if (!user) return null

    // 1. Try secure RPC function if available
    try {
      const { data: rpcData, error: rpcError } = await this.client.rpc('get_my_physiotherapist')
      if (!rpcError && rpcData && Array.isArray(rpcData) && rpcData[0]) {
        return {
          ...rpcData[0],
          assignment_status: 'active'
        } as PhysiotherapistDirectoryEntry
      } else if (!rpcError && rpcData && typeof rpcData === 'object' && !Array.isArray(rpcData) && 'id' in rpcData) {
        return {
          ...(rpcData as Record<string, unknown>),
          assignment_status: 'active'
        } as unknown as PhysiotherapistDirectoryEntry
      }
    } catch {
      // RPC might not exist yet if migration pending
    }

    // 2. Query assignment table directly (canonical column is physiotherapist_id)
    let physioId: string | null = null
    try {
      const assignment = await this.fetchPatientAssignment(user.id)
      if (assignment?.physiotherapist_id) physioId = assignment.physiotherapist_id
    } catch {
      // ignore and try metadata fallback
    }

    // 3. Fallback to patient_details stored at registration
    if (!physioId) {
      const patientDetails = user.user_metadata?.patient_details as { selectedPhysioId?: string } | undefined
      if (patientDetails?.selectedPhysioId) {
        physioId = patientDetails.selectedPhysioId
      }
    }

    if (!physioId) return null

    // 4. Retrieve physiotherapist details from list_available_physiotherapists
    const { data, error } = await this.client.rpc('list_available_physiotherapists')
    if (error) throw error

    const physiotherapists = (data ?? []) as PhysiotherapistDirectoryEntry[]
    const found = physiotherapists.find((p) => p.id === physioId)
    if (found) {
      return {
        ...found,
        assignment_status: 'active'
      }
    }

    // If not in the list, query profiles directly
    const { data: physioProfile } = await this.client
      .from('profiles')
      .select('id, full_name, email')
      .eq('id', physioId)
      .maybeSingle()

    if (physioProfile) {
      return {
        id: physioProfile.id,
        full_name: physioProfile.full_name,
        email: physioProfile.email,
        qualification: 'Physiotherapist',
        specialization: 'General Physiotherapy',
        experience_years: 0,
        biography: null,
        professional_registration: null,
        assignment_status: 'active',
      }
    }

    return null
  }


  
async getCurrentProfile(): Promise<Profile | null> {
  const { data: sessionData, error: sessionError } =
    await this.client.auth.getSession();

  if (sessionError) throw sessionError;

  const user = sessionData.session?.user;
  if (!user) return null;

  const { data: profile, error: profileError } = await this.client
    .from('profiles')
    .select('id, email, full_name, role, created_at')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) throw profileError;

  let activeProfile = profile;

  if (!activeProfile) {
    // If profiles row was missing, attempt self-healing insert from auth metadata before failing
    const rawFullName = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '';
    const userRole = (user.user_metadata?.role === 'physio' ? 'physio' : 'patient') as Role;
    try {
      const { data: insertedProf, error: insertErr } = await this.client
        .from('profiles')
        .insert({
          id: user.id,
          email: user.email || '',
          full_name: rawFullName,
          role: userRole,
        })
        .select()
        .single();
      if (!insertErr && insertedProf) {
        activeProfile = insertedProf;
      }
    } catch {
      // ignore
    }
  }

  if (!activeProfile) {
    throw new Error(
      'Your account is signed in, but its profile is missing in Supabase.'
    );
  }

  // Backfill full_name or email from auth user if currently blank or synthetic
  const metaFullName = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '';
  const metaEmail = user.email?.trim() || null;
  const missingName = !activeProfile.full_name || activeProfile.full_name.trim() === '' || activeProfile.full_name.toLowerCase().startsWith('patient (');
  const missingEmail = !activeProfile.email || activeProfile.email.trim() === '';

  if ((missingName && metaFullName) || (missingEmail && metaEmail)) {
    try {
      const updatePayload: Record<string, unknown> = {};
      if (missingName && metaFullName) updatePayload.full_name = metaFullName;
      if (missingEmail && metaEmail) updatePayload.email = metaEmail;

      await this.client.from('profiles').update(updatePayload).eq('id', user.id);
      if (missingName && metaFullName) activeProfile.full_name = metaFullName;
      if (missingEmail && metaEmail) activeProfile.email = metaEmail;
    } catch (backfillErr) {
      console.warn('Could not backfill profile details:', backfillErr);
    }
  }

  const resolvedProfile = activeProfile;

  if (resolvedProfile.role === 'patient') {
    const { data: patient, error } = await this.client
      .from('patient_profiles')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      console.warn('Could not load patient profile details:', error.message)
      return resolvedProfile as Profile
    }

    const pRow = patient as Record<string, unknown> | null
    let limitationsStr = ''
    if (pRow?.movement_limitations) {
      if (Array.isArray(pRow.movement_limitations)) {
        limitationsStr = pRow.movement_limitations.join(', ')
      } else if (typeof pRow.movement_limitations === 'string') {
        limitationsStr = pRow.movement_limitations
      }
    }

    return {
      ...(resolvedProfile as Profile),
      patient_details: pRow
        ? {
            age: typeof pRow.age === 'number' ? pRow.age : null,
            injuryLocation: String(pRow.injury_or_pain_location ?? ''),
            injuryType: String(pRow.injury_or_pain_type ?? ''),
            description: String(pRow.description ?? ''),
            duration: String(pRow.duration ?? ''),
            movementLimitations: limitationsStr,
          }
        : undefined,
    };
  }

  if (resolvedProfile.role === 'physio') {
    const { data: physio, error } = await this.client
      .from('physiotherapist_profiles')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      console.warn('Could not load physiotherapist professional profile:', error.message)
      return resolvedProfile as Profile
    }

    const row = physio as Record<string, unknown> | null
    return {
      ...(resolvedProfile as Profile),
      physio_details: row
        ? {
            qualification: String(row.qualification ?? row.degree ?? ''),
            specialization: String(row.specialization ?? ''),
            experienceYears: Number(row.experience_years ?? 0),
            biography: typeof row.biography === 'string' ? row.biography : '',
            registration: String(row.professional_registration ?? row.registration_number ?? ''),
          }
        : undefined,
    };
  }

  return resolvedProfile as Profile;
}


  onAuthChange(cb: () => void) {
    const { data } = this.client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        setTimeout(cb, 0)
      }
    })
    return () => data.subscription.unsubscribe()
  }

  async signIn(email: string, password: string) {
    const { error } = await this.client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
    if (error) {
      if (error.message?.toLowerCase().includes('email not confirmed')) {
        throw new Error('Your email address has not been confirmed yet. Please check your email for the confirmation link.')
      }
      throw error
    }
  }

  async signUp(email: string, password: string, fullName: string, role: Role, details?: RegistrationDetails) {
    const storedRole: Role = role === 'physio' ? 'physio' : 'patient'
    const { data, error } = await this.client.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: {
          full_name: fullName,
          role: storedRole,
          ...(details?.patientDetails ? { patient_details: details.patientDetails } : {}),
          ...(details?.physioDetails ? { physio_details: details.physioDetails } : {}),
        }
      }
    })
    if (error) throw error
    if (data.session) {
      // A session immediately after signup means Supabase email confirmation is
      // disabled. Do not silently treat that as a verified signup.
      await this.client.auth.signOut()
      throw new Error(
        'Email verification is not enforced by Supabase Auth. Enable email confirmations in your Supabase Auth settings, then try registering again.'
      )
    }
    return { needsConfirmation: true }
  }

  async verifySignupOtp(email: string, token: string): Promise<Role> {
    const normalizedEmail = email.trim().toLowerCase()
    const normalizedToken = token.trim()
    if (!normalizedEmail || !/^\d{6,8}$/.test(normalizedToken)) {
      throw new Error('Enter the 6–8 digit code sent to your email.')
    }

    const { data, error } = await this.client.auth.verifyOtp({
      email: normalizedEmail,
      token: normalizedToken,
      type: 'signup',
    })
    if (error) throw error

    const role = data.user?.user_metadata?.role
    if (role !== 'patient' && role !== 'physio') {
      throw new Error('Email verified, but the account role could not be confirmed. Please contact support.')
    }

    // Atomically synchronize profile row and assignments after OTP verification
    const user = data.user
    if (user && typeof this.client.from === 'function') {
      const rawFullName = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : ''
      const userEmail = (user.email || normalizedEmail).trim().toLowerCase()

      try {
        const { data: existingProf } = await this.client
          .from('profiles')
          .select('id, full_name, email')
          .eq('id', user.id)
          .maybeSingle()

        if (!existingProf) {
          await this.client.from('profiles').insert({
            id: user.id,
            email: userEmail,
            full_name: rawFullName,
            role,
          })
        } else {
          const updatePayload: Record<string, unknown> = {}
          if (rawFullName && (!existingProf.full_name || existingProf.full_name.trim() === '')) {
            updatePayload.full_name = rawFullName
          }
          if (userEmail && (!existingProf.email || existingProf.email.trim() === '')) {
            updatePayload.email = userEmail
          }
          if (Object.keys(updatePayload).length > 0) {
            await this.client.from('profiles').update(updatePayload).eq('id', user.id)
          }
        }

        if (role === 'patient') {
          const patientDetails = user.user_metadata?.patient_details as Record<string, unknown> | undefined
          if (patientDetails) {
            const movementVal = Array.isArray(patientDetails.movementLimitations)
              ? patientDetails.movementLimitations.map(String)
              : (typeof patientDetails.movementLimitations === 'string' && patientDetails.movementLimitations.trim()
                  ? patientDetails.movementLimitations.split(',').map((s) => s.trim())
                  : [])

            try {
              await this.client.from('patient_profiles').upsert({
                user_id: user.id,
                injury_or_pain_location: String(patientDetails.injuryLocation || 'Not specified'),
                injury_or_pain_type: String(patientDetails.injuryType || 'General Physiotherapy'),
                description: String(patientDetails.description || ''),
                duration: String(patientDetails.duration || 'Not specified'),
                movement_limitations: movementVal,
              }, { onConflict: 'user_id' });
            } catch {
              // ignore
            }

            const selectedPhysioId = typeof patientDetails.selectedPhysioId === 'string' ? patientDetails.selectedPhysioId : null;
            if (selectedPhysioId) {
              try {
                await this.client.from('physiotherapist_patient_assignments').upsert({
                  patient_id: user.id,
                  physio_id: selectedPhysioId,
                }, { onConflict: 'physio_id, patient_id' });
              } catch {
                try {
                  await this.client.from('physiotherapist_patient_assignments').insert({
                    patient_id: user.id,
                    physio_id: selectedPhysioId,
                  });
                } catch {
                  // ignore
                }
              }
            }
          }
        } else if (role === 'physio') {
          const physioDetails = user.user_metadata?.physio_details as Record<string, unknown> | undefined;
          if (physioDetails) {
            try {
              await this.client.from('physiotherapist_profiles').upsert({
                user_id: user.id,
                degree: String(physioDetails.qualification || 'Not specified'),
                specialization: String(physioDetails.specialization || 'Not specified'),
                experience_years: Number(physioDetails.experienceYears || 0),
                registration_number: typeof physioDetails.registration === 'string' ? physioDetails.registration : null,
              }, { onConflict: 'user_id' });
            } catch {
              // ignore
            }
          }
        }
      } catch (syncErr) {
        console.warn('Profile synchronization note after OTP verification:', syncErr)
      }
    }

    return role
  }

  async resendSignupOtp(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail) throw new Error('Enter your email address first.')

    const { error } = await this.client.auth.resend({
      type: 'signup',
      email: normalizedEmail,
    })
    if (error) throw error
  }

  async signOut() {
    await this.client.auth.signOut()
  }

  async saveSession(session: NewSession, reps: NewRep[]): Promise<SessionRecord> {
    const { data, error } = await this.client.from('exercise_sessions').insert(session).select().single()
    if (error) throw error

    let assignedPhysioId: string | null = null
    try {
      const physio = await this.getMyPhysiotherapist()
      if (physio?.id) assignedPhysioId = physio.id
    } catch (e) {
      console.warn('Could not determine assigned physio for rep routing:', e)
    }

    if (reps.length) {
      const { error: repError } = await this.client
        .from('reps')
        .insert(reps.map((r) => ({
          ...r,
          session_id: data.id,
          frames: r.needs_review ? r.frames : null,
          assigned_physio_id: assignedPhysioId,
          review_status: r.needs_review ? 'pending' : 'not_required'
        })))
      if (repError) throw repError
    }
    if (reps.some((r) => r.needs_review)) await this.routeForReview(data.id)
    return toSession(data)
  }

  async updateSessionVideoPath(sessionId: string, videoStoragePath: string): Promise<void> {
    const { error } = await this.client
      .from('exercise_sessions')
      .update({ video_storage_path: videoStoragePath })
      .eq('id', sessionId)

    if (error) throw error
  }

  /** Asks the FastAPI service to assign flagged reps to a physiotherapist. */
  private async routeForReview(sessionId: string) {
    if (!this.apiUrl) return
    const { data } = await this.client.auth.getSession()
    try {
      const res = await fetch(`${this.apiUrl}/api/reviews/route`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
        body: JSON.stringify({ session_id: sessionId }),
      })
      if (!res.ok) console.warn('Review routing failed', res.status, await res.text())
    } catch (err) {
      // Unassigned reps still show up in every physiotherapist's queue.
      console.warn('Review routing service unreachable', err)
    }
  }

  async listMySessions(): Promise<SessionRecord[]> {
    const profile = await this.getCurrentProfile()
    const { data, error } = await this.client
      .from('exercise_sessions')
      .select('*')
      .eq('patient_id', profile?.id ?? '')
      .order('started_at', { ascending: false })
    if (error) throw error
    return data.map(toSession)
  }

  async listMyReviews(): Promise<PatientSessionReview[]> {
    const profile = await this.getCurrentProfile()
    if (!profile) return []

    const { data: sessions, error: sErr } = await this.client
      .from('exercise_sessions')
      .select('*')
      .eq('patient_id', profile.id)
      .order('started_at', { ascending: false })

    if (sErr) throw sErr
    if (!sessions || !sessions.length) return []

    const sessionIds = sessions.map((s) => s.id)
    const { data: reps, error: rErr } = await this.client
      .from('reps')
      .select('id, session_id, rep_index, needs_review, review_status, reviews(*)')
      .in('session_id', sessionIds)

    if (rErr) throw rErr

    const repsBySession = new Map<string, typeof reps>()
    for (const r of reps ?? []) {
      const list = repsBySession.get(r.session_id) ?? []
      list.push(r)
      repsBySession.set(r.session_id, list)
    }

    const result: PatientSessionReview[] = []
    for (const rawSession of sessions) {
      const session = toSession(rawSession)
      const sessionReps = repsBySession.get(session.id) ?? []

      const reviews: PatientReviewRecord[] = []
      const mappedReps = sessionReps.map((rep) => {
        const revList = Array.isArray(rep.reviews) ? rep.reviews : (rep.reviews ? [rep.reviews] : [])
        const review = revList[0] ?? null
        if (review) {
          reviews.push({
            repId: rep.id,
            repIndex: rep.rep_index,
            verdict: review.verdict,
            comment: review.comment,
            createdAt: review.created_at,
          })
        }
        return {
          needs_review: Boolean(rep.needs_review),
          review_status: (rep.review_status ?? 'not_required') as RepRecord['review_status'],
          review,
        }
      })

      const status = sessionReviewStatus(mappedReps)

      result.push({
        session,
        status,
        reviews,
      })
    }

    return result
  }

  async getSession(id: string) {
    const { data: session, error } = await this.client.from('exercise_sessions').select('*').eq('id', id).single()
    if (error) throw error
    const { data: reps, error: repError } = await this.client
      .from('reps')
      .select('id, session_id, patient_id, rep_index, is_correct, confidence, needs_review, feedback, metrics, review_status, assigned_physio_id, created_at, reviews(*)')
      .eq('session_id', id)
      .order('rep_index')
    if (repError) throw repError
    return { session: toSession(session), reps: reps.map((r) => toRep({ ...r, frames: null })) }
  }

  async listAssignedSessions(): Promise<AssignedSessionItem[]> {
    const profile = await this.requirePhysio()
    const assignments = await this.listActiveAssignmentRows(profile.id)
    const patientIds = [...new Set(assignments.map((a) => a.patient_id))]
    if (!patientIds.length) return []

    const [
      { data: sessions, error: sessionsError },
      { data: reps, error: repsError },
      patientById,
    ] = await Promise.all([
      this.client
        .from('exercise_sessions')
        .select('*')
        .in('patient_id', patientIds)
        .order('started_at', { ascending: false })
        .limit(200),
      this.client
        .from('reps')
        .select('id, session_id, patient_id, needs_review, review_status, reviews(id, verdict, comment, created_at, physio_id)')
        .in('patient_id', patientIds),
      this.loadProfilesById(patientIds),
    ])

    if (sessionsError) throw new Error(`Could not load patient workouts: ${sessionsError.message}`)
    if (repsError) throw new Error(`Could not load repetition records: ${repsError.message}`)

    const repsBySession = new Map<string, RepRecord[]>()
    for (const row of reps ?? []) {
      const mapped = toRep(row as Record<string, unknown>)
      const list = repsBySession.get(mapped.session_id) ?? []
      list.push(mapped)
      repsBySession.set(mapped.session_id, list)
    }

    return (sessions ?? []).map((row) => {
      const session = toSession(row)
      const sessionReps = repsBySession.get(session.id) ?? []
      return {
        session,
        patient: patientById.get(session.patient_id) ?? this.placeholderPatient(session.patient_id),
        pendingReviews: countPendingReviews(sessionReps),
        reviewedReps: countCompletedReviews(sessionReps),
        reviewStatus: sessionReviewStatus(sessionReps),
        hasVideo: Boolean(session.video_storage_path),
      }
    })
  }

  async listAssignedPatients(): Promise<AssignedPatient[]> {
    const profile = await this.requirePhysio()
    const assignments = await this.listActiveAssignmentRows(profile.id)
    if (!assignments.length) return []

    const patientIds = [...new Set(assignments.map((a) => a.patient_id))]

    const [
      profileById,
      { data: patientProfilesData, error: patientProfilesError },
      { data: sessionsData, error: sessionsError },
      { data: repsData, error: repsError },
    ] = await Promise.all([
      this.loadProfilesById(patientIds),
      this.client.from('patient_profiles').select('*').in('user_id', patientIds),
      this.client.from('exercise_sessions').select('id, patient_id, started_at').in('patient_id', patientIds).order('started_at', { ascending: false }),
      this.client.from('reps').select('id, patient_id, needs_review, review_status, reviews(id)').in('patient_id', patientIds),
    ])

    if (patientProfilesError) throw new Error(`Could not load clinical patient details: ${patientProfilesError.message}`)
    if (sessionsError) throw new Error(`Could not load exercise sessions: ${sessionsError.message}`)
    if (repsError) throw new Error(`Could not load repetition records: ${repsError.message}`)

    const patientProfileById = new Map((patientProfilesData ?? []).map((p) => [p.user_id, p]))
    const sessionsByPatient = new Map<string, Array<{ id: string; started_at: string }>>()
    for (const s of (sessionsData ?? [])) {
      const list = sessionsByPatient.get(s.patient_id) ?? []
      list.push(s)
      sessionsByPatient.set(s.patient_id, list)
    }

    const repsByPatient = new Map<string, RepRecord[]>()
    for (const r of (repsData ?? [])) {
      const mapped = toRep(r as Record<string, unknown>)
      const list = repsByPatient.get(mapped.patient_id) ?? []
      list.push(mapped)
      repsByPatient.set(mapped.patient_id, list)
    }

    const assignmentDateById = new Map(assignments.map((a) => [a.patient_id, a.assigned_at]))

    return patientIds.map((pid) => {
      const prof = profileById.get(pid)
      const pprof = patientProfileById.get(pid)
      const patientSessions = sessionsByPatient.get(pid) ?? []
      const patientReps = repsByPatient.get(pid) ?? []
      const pendingReviews = countPendingReviews(patientReps)
      const reviewedReps = countCompletedReviews(patientReps)
      const lastActivity = patientSessions[0]?.started_at ?? null

      let status: AssignedPatient['status'] = 'no_sessions'
      if (pendingReviews > 0) status = 'needs_review'
      else if (patientSessions.length > 0) status = 'up_to_date'

      const rawName = prof?.full_name?.trim() || ''
      const email = prof?.email?.trim() || null
      const resolvedName = (rawName && !rawName.toLowerCase().startsWith('patient ('))
        ? rawName
        : (email || 'Name not provided')

      return {
        id: pid,
        full_name: resolvedName,
        email,
        age: typeof pprof?.age === 'number' ? pprof.age : null,
        assigned_at: assignmentDateById.get(pid) ?? new Date().toISOString(),
        injury_location: pprof?.injury_or_pain_location || 'Not specified',
        injury_type: pprof?.injury_or_pain_type || 'General Physiotherapy',
        description: pprof?.description || '',
        duration: pprof?.duration || 'Not specified',
        movement_limitations: this.normalizeLimitations(pprof?.movement_limitations),
        total_sessions: patientSessions.length,
        pending_reviews: pendingReviews,
        reviewed_reps: reviewedReps,
        last_activity: lastActivity,
        status,
      }
    })
  }

  async getPatientDetail(patientId: string): Promise<PatientProfileDetail> {
    const profile = await this.requirePhysio()
    const assignments = await this.listActiveAssignmentRows(profile.id)
    let assignment = assignments.find((a) => a.patient_id === patientId)
    if (!assignment) {
      // Also check if any repetitions for this patient are assigned to this physiotherapist
      const { data: repCheck } = await this.client
        .from('reps')
        .select('created_at')
        .eq('patient_id', patientId)
        .eq('assigned_physio_id', profile.id)
        .limit(1)
        .maybeSingle()

      if (repCheck) {
        assignment = {
          patient_id: patientId,
          assigned_at: (repCheck.created_at as string) || new Date().toISOString(),
        }
      }
    }

    if (!assignment) {
      throw new Error('You can only view patients assigned to you.')
    }

    const [
      { data: profData, error: profError },
      { data: pprofData, error: pprofError },
      { data: sessionsData, error: sessionsError },
      { data: repsData, error: repsError },
    ] = await Promise.all([
      this.client.from('profiles').select('id, full_name, email').eq('id', patientId).maybeSingle(),
      this.client.from('patient_profiles').select('*').eq('user_id', patientId).maybeSingle(),
      this.client.from('exercise_sessions').select('*').eq('patient_id', patientId).order('started_at', { ascending: false }),
      this.client.from('reps').select('*, reviews(*)').eq('patient_id', patientId).order('rep_index', { ascending: true }),
    ])

    if (profError) {
      console.warn('Notice loading patient profile from table:', profError.message)
    }
    if (pprofError) throw new Error(`Could not load clinical details: ${pprofError.message}`)
    if (sessionsError) throw new Error(`Could not load this patient's sessions: ${sessionsError.message}`)
    if (repsError) throw new Error(`Could not load this patient's repetitions: ${repsError.message}`)

    const repsBySession = new Map<string, RepRecord[]>()
    for (const r of (repsData ?? [])) {
      const list = repsBySession.get(r.session_id) ?? []
      list.push(toRep(r as Record<string, unknown>))
      repsBySession.set(r.session_id, list)
    }

    let totalRepsCount = 0
    let correctRepsCount = 0
    const reviewsList: PatientProfileDetail['reviews'] = []

    const formattedSessions = (sessionsData ?? []).map((rawSession) => {
      const session = toSession(rawSession)
      const sessionReps = repsBySession.get(session.id) ?? []
      totalRepsCount += session.total_reps || sessionReps.length
      correctRepsCount += session.correct_reps || sessionReps.filter((r) => r.is_correct).length

      for (const item of sessionReps) {
        if (item.review) {
          reviewsList.push({
            repId: item.id,
            repIndex: item.rep_index,
            exercise: session.exercise || 'Bicep curl',
            verdict: item.review.verdict,
            comment: item.review.comment,
            createdAt: item.review.created_at,
          })
        }
      }

      return {
        session,
        reps: sessionReps,
        status: sessionReviewStatus(sessionReps),
      }
    })

    const allReps = [...repsBySession.values()].flat()
    const pendingCount = countPendingReviews(allReps)
    const reviewedCount = countCompletedReviews(allReps)

    let status: AssignedPatient['status'] = 'no_sessions'
    if (pendingCount > 0) status = 'needs_review'
    else if ((sessionsData ?? []).length > 0) status = 'up_to_date'

    let rawName = profData?.full_name?.trim() || ''
    let email = profData?.email?.trim() || null

    if (!rawName || !email) {
      try {
        const { data: rpcData } = await this.client.rpc('get_assigned_patient_profiles')
        if (Array.isArray(rpcData)) {
          const match = rpcData.find((p: Record<string, unknown>) => p.id === patientId)
          if (match) {
            if (!rawName && typeof match.full_name === 'string') rawName = match.full_name.trim()
            if (!email && typeof match.email === 'string') email = match.email.trim()
          }
        }
      } catch {
        // ignore
      }
    }

    const resolvedName = (rawName && !rawName.toLowerCase().startsWith('patient ('))
      ? rawName
      : (email || 'Name not provided')

    const assignedPatient: AssignedPatient = {
      id: patientId,
      full_name: resolvedName,
      email,
      age: typeof pprofData?.age === 'number' ? pprofData.age : null,
      assigned_at: assignment.assigned_at,
      injury_location: pprofData?.injury_or_pain_location || 'Not specified',
      injury_type: pprofData?.injury_or_pain_type || 'General Physiotherapy',
      description: pprofData?.description || '',
      duration: pprofData?.duration || 'Not specified',
      movement_limitations: this.normalizeLimitations(pprofData?.movement_limitations),
      total_sessions: (sessionsData ?? []).length,
      pending_reviews: pendingCount,
      reviewed_reps: reviewedCount,
      last_activity: sessionsData?.[0]?.started_at ?? null,
      status,
    }

    return {
      patient: assignedPatient,
      sessions: formattedSessions,
      reviews: reviewsList.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      progress: {
        totalSessions: (sessionsData ?? []).length,
        totalReps: totalRepsCount,
        avgAccuracy: totalRepsCount > 0 ? Math.round((correctRepsCount / totalRepsCount) * 100) : 0,
        sessionDates: (sessionsData ?? []).map((s) => s.started_at),
      },
    }
  }

  async getPhysioDashboardStats(): Promise<PhysioDashboardStats> {
    const [patients, recentActivity, pendingQueue, reviewedQueue] = await Promise.all([
      this.listAssignedPatients(),
      this.listAssignedSessions(),
      this.listReviewQueue('pending'),
      this.listReviewQueue('reviewed'),
    ])

    const recentReviews = reviewedQueue
      .slice()
      .sort((a, b) => (b.rep.review?.created_at ?? '').localeCompare(a.rep.review?.created_at ?? ''))
      .slice(0, 5)
      .map(({ rep, session, patient }) => ({
        repId: rep.id,
        repIndex: rep.rep_index,
        patientName: patient.full_name || patient.email || 'Patient',
        exercise: session.exercise || 'Bicep curl',
        verdict: (rep.review?.verdict ?? (rep.is_correct ? 'correct' : 'incorrect')) as Verdict,
        comment: rep.review?.comment || '',
        reviewedAt: rep.review?.created_at || rep.created_at,
      }))

    return {
      totalPatients: patients.length,
      activePatients: patients.filter((p) => p.total_sessions > 0).length,
      pendingReviews: pendingQueue.length,
      completedReviews: reviewedQueue.length,
      totalSessions: patients.reduce((acc, p) => acc + p.total_sessions, 0),
      recentActivity: recentActivity.slice(0, 8),
      recentReviews,
    }
  }

  async listReviewQueue(status: 'pending' | 'reviewed'): Promise<QueueItem[]> {
    const profile = await this.requirePhysio()
    const assignments = await this.listActiveAssignmentRows(profile.id)
    const patientIds = [...new Set(assignments.map((a) => a.patient_id))]

    let query = this.client
      .from('reps')
      .select('id, session_id, patient_id, rep_index, is_correct, confidence, needs_review, feedback, metrics, review_status, assigned_physio_id, created_at, reviews(*), exercise_sessions(*)')
      .eq('needs_review', true)

    if (patientIds.length > 0) {
      query = query.or(`assigned_physio_id.eq.${profile.id},patient_id.in.(${patientIds.join(',')})`)
    } else {
      query = query.eq('assigned_physio_id', profile.id)
    }

    const { data, error } = await query
      .order('created_at', { ascending: status === 'pending' })
      .limit(500)
    if (error) throw new Error(`Could not load ${status} reviews: ${error.message}`)

    const patientById = await this.loadProfilesById(
      [...new Set((data ?? []).map((row) => row.patient_id as string).filter(Boolean))]
    )

    const items = (data ?? []).map((row) => {
      const patient = row.patient_id ? patientById.get(row.patient_id as string) : undefined
      return this.toQueueItem({ ...row, profiles: patient ?? null, frames: null })
    })

    const filtered = items.filter(({ rep }) => (status === 'pending' ? isRepPendingReview(rep) : isRepReviewed(rep)))
    if (status === 'reviewed') {
      filtered.sort((a, b) => (b.rep.review?.created_at ?? b.rep.created_at).localeCompare(a.rep.review?.created_at ?? a.rep.created_at))
    }
    return filtered
  }

  async getQueueItem(repId: string): Promise<QueueItem> {
    const profile = await this.requirePhysio()
    const { data, error } = await this.client
      .from('reps')
      .select('*, reviews(*), exercise_sessions(*)')
      .eq('id', repId)
      .single()
    if (error) throw new Error(`Could not load this repetition: ${error.message}`)

    const assigned = await this.listActiveAssignmentRows(profile.id)
    const authorized = assigned.some((a) => a.patient_id === data.patient_id) || data.assigned_physio_id === profile.id
    if (!authorized) throw new Error('You can only review repetitions for patients assigned to you.')

    let patientProfile: Profile | null = null
    if (data.patient_id) {
      const { data: fetchedProfile, error: profileError } = await this.client
        .from('profiles')
        .select('id, email, full_name, role')
        .eq('id', data.patient_id)
        .maybeSingle()
      if (profileError) throw new Error(`Could not load the patient record: ${profileError.message}`)
      patientProfile = fetchedProfile as Profile | null
    }

    return this.toQueueItem({ ...data, profiles: patientProfile })
  }

  private toQueueItem(row: Record<string, unknown>): QueueItem {
    const { exercise_sessions, profiles, ...rep } = row
    const rawProfile = Array.isArray(profiles) ? profiles[0] : profiles
    const rawSession = Array.isArray(exercise_sessions) ? exercise_sessions[0] : exercise_sessions

    let patientProfile: Profile
    if (rawProfile) {
      const p = rawProfile as Profile
      const rawName = p.full_name?.trim() || ''
      const email = p.email?.trim() || null
      const resolvedName = (rawName && !rawName.toLowerCase().startsWith('patient ('))
        ? rawName
        : (email || 'Name not provided')
      patientProfile = { ...p, full_name: resolvedName }
    } else {
      patientProfile = {
        id: (rep.patient_id as string) || '',
        email: null,
        full_name: 'Name not provided',
        role: 'patient',
      }
    }

    return {
      rep: toRep(rep),
      session: toSession(rawSession as Record<string, unknown> | undefined),
      patient: patientProfile,
    }
  }

  async submitReview(repId: string, verdict: Verdict, comment: string) {
    const profile = await this.requirePhysio()
    const item = await this.getQueueItem(repId)
    if (!item.rep.needs_review) {
      throw new Error('This repetition does not require professional review.')
    }

    const payload = { rep_id: repId, verdict, comment, physio_id: profile.id }
    const { data: existing, error: existingError } = await this.client
      .from('reviews')
      .select('id')
      .eq('rep_id', repId)
      .maybeSingle()
    if (existingError) throw new Error(`Could not check existing review: ${existingError.message}`)

    if (existing?.id) {
      const { error } = await this.client
        .from('reviews')
        .update({ verdict, comment })
        .eq('id', existing.id)
        .eq('physio_id', profile.id)
      if (error) throw new Error(`Could not update the review: ${error.message}`)
    } else {
      const { error } = await this.client.from('reviews').insert(payload)
      if (error) throw new Error(`Could not save the review: ${error.message}`)
    }

    const { error: statusError } = await this.client
      .from('reps')
      .update({ review_status: 'reviewed' })
      .eq('id', repId)
    if (statusError) {
      console.warn('Review saved but review_status update failed:', statusError.message)
    }

    const { data: saved, error: verifyError } = await this.client
      .from('reviews')
      .select('id')
      .eq('rep_id', repId)
      .maybeSingle()
    if (verifyError || !saved?.id) {
      throw new Error(verifyError?.message || 'The review was not persisted. Please try again.')
    }
  }

  async listPrescriptions(patientId?: string): Promise<ExercisePrescription[]> {
    const profile = await this.getCurrentProfile()
    if (!profile) return []
    const targetId = patientId || profile.id

    try {
      const { data, error } = await this.client
        .from('patient_exercise_prescriptions')
        .select('*')
        .eq('patient_id', targetId)
        .order('created_at', { ascending: false })

      if (error) {
        console.warn('Could not query patient_exercise_prescriptions:', error.message)
        return []
      }
      return (data ?? []) as ExercisePrescription[]
    } catch (err) {
      console.warn('Prescriptions query failed:', err)
      return []
    }
  }

  async savePrescription(
    prescription: Omit<ExercisePrescription, 'id' | 'created_at' | 'updated_at'>,
  ): Promise<ExercisePrescription> {
    const profile = await this.getCurrentProfile()
    if (!profile || profile.role !== 'physio') {
      throw new Error('Only registered physiotherapists can prescribe exercises.')
    }

    const payload = {
      ...prescription,
      physio_id: profile.id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    const { data, error } = await this.client
      .from('patient_exercise_prescriptions')
      .insert(payload)
      .select()
      .single()

    if (error) throw new Error(`Failed to save exercise prescription: ${error.message}`)
    return data as ExercisePrescription
  }

  async updatePrescriptionStatus(
    prescriptionId: string,
    status: 'active' | 'discontinued',
  ): Promise<void> {
    const profile = await this.getCurrentProfile()
    if (!profile || profile.role !== 'physio') {
      throw new Error('Only registered physiotherapists can modify prescriptions.')
    }

    const { error } = await this.client
      .from('patient_exercise_prescriptions')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', prescriptionId)

    if (error) throw new Error(`Failed to update prescription status: ${error.message}`)
  }

  async updatePatientProfile(data: {
    full_name?: string
    age?: number | null
    injuryLocation?: string
    injuryType?: string
    description?: string
    duration?: string
    movementLimitations?: string
  }): Promise<Profile> {
    const { data: authData, error: authError } = await this.client.auth.getUser()
    if (authError || !authData.user) throw new Error('Not authenticated')
    const userId = authData.user.id

    // 1. Update full_name in profiles if provided
    if (data.full_name !== undefined) {
      const cleanName = data.full_name.trim()
      const { error: profError } = await this.client
        .from('profiles')
        .update({ full_name: cleanName })
        .eq('id', userId)
      if (profError) throw new Error(`Could not update name: ${profError.message}`)
    }

    // 2. Parse movement limitations
    let limitationsArr: string[] = []
    if (data.movementLimitations !== undefined) {
      limitationsArr = data.movementLimitations
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    }

    // 3. Upsert patient_profiles
    const updates: Record<string, unknown> = {
      user_id: userId,
      updated_at: new Date().toISOString(),
    }
    if (data.age !== undefined) updates.age = data.age
    if (data.injuryLocation !== undefined) updates.injury_or_pain_location = data.injuryLocation.trim()
    if (data.injuryType !== undefined) updates.injury_or_pain_type = data.injuryType.trim()
    if (data.description !== undefined) updates.description = data.description.trim()
    if (data.duration !== undefined) updates.duration = data.duration.trim()
    if (data.movementLimitations !== undefined) updates.movement_limitations = limitationsArr

    const { error: pprofError } = await this.client
      .from('patient_profiles')
      .upsert(updates)
      .eq('user_id', userId)

    if (pprofError) throw new Error(`Could not update clinical details: ${pprofError.message}`)

    const refreshed = await this.getCurrentProfile()
    if (!refreshed) throw new Error('Could not reload updated profile')
    return refreshed
  }

  async updatePhysioProfile(data: {
    full_name?: string
    qualification?: string
    specialization?: string
    experienceYears?: number
    biography?: string
    registration?: string
  }): Promise<Profile> {
    const { data: authData, error: authError } = await this.client.auth.getUser()
    if (authError || !authData.user) throw new Error('Not authenticated')
    const userId = authData.user.id

    // 1. Update full_name in profiles if provided
    if (data.full_name !== undefined) {
      const cleanName = data.full_name.trim()
      const { error: profError } = await this.client
        .from('profiles')
        .update({ full_name: cleanName })
        .eq('id', userId)
      if (profError) throw new Error(`Could not update name: ${profError.message}`)
    }

    // 2. Upsert physiotherapist_profiles with verified columns: degree, registration_number
    const updates: Record<string, unknown> = {
      user_id: userId,
      updated_at: new Date().toISOString(),
    }
    if (data.qualification !== undefined) updates.degree = data.qualification.trim()
    if (data.specialization !== undefined) updates.specialization = data.specialization.trim()
    if (data.experienceYears !== undefined) updates.experience_years = Math.max(0, data.experienceYears)
    if (data.registration !== undefined) updates.registration_number = data.registration.trim()

    const { error: physioError } = await this.client
      .from('physiotherapist_profiles')
      .upsert(updates)
      .eq('user_id', userId)

    if (physioError) throw new Error(`Could not update professional details: ${physioError.message}`)

    const refreshed = await this.getCurrentProfile()
    if (!refreshed) throw new Error('Could not reload updated profile')
    return refreshed
  }
}
