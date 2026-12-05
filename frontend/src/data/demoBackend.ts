import type { DataBackend, NewRep, NewSession, Profile, QueueItem, AssignedSessionItem, RegistrationDetails, RepRecord, Role, SessionRecord, Verdict, PhysiotherapistDirectoryEntry, PatientSessionReview, PatientReviewRecord, AssignedPatient, PhysioDashboardStats, PatientProfileDetail, ExercisePrescription } from './types'
import { countCompletedReviews, countPendingReviews, isRepPendingReview, isRepReviewed, sessionReviewStatus } from './reviewStatus'

/**
 * Browser-only stand-in for Supabase, used when no Supabase keys are
 * configured. Everything lives in localStorage on this device.
 */
interface DemoDb {
  users: (Profile & { password: string })[]
  sessions: SessionRecord[]
  reps: RepRecord[]
  prescriptions?: ExercisePrescription[]
}

const KEY = 'physio-demo-db'
const CURRENT = 'physio-demo-user'

const uid = () => crypto.randomUUID()

const SEED: DemoDb = {
  users: [
    { id: 'demo-patient', email: 'patient@demo.local', full_name: 'Priya Patient', role: 'patient', password: 'password123' },
    { id: 'demo-physio', email: 'physio@demo.local', full_name: 'Dr. Rahul Physio', role: 'physio', password: 'password123' },
  ],
  sessions: [],
  reps: [],
  prescriptions: [
    {
      id: 'demo-rx-1',
      patient_id: 'demo-patient',
      physio_id: 'demo-physio',
      exercise_id: 'bicep_curl',
      target_reps: 10,
      target_sets: 3,
      frequency: 'Once daily',
      notes: 'Focus on full extension at the bottom. Keep upper arm steady.',
      status: 'active',
      created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
      updated_at: new Date(Date.now() - 86400000 * 3).toISOString(),
    },
    {
      id: 'demo-rx-2',
      patient_id: 'demo-patient',
      physio_id: 'demo-physio',
      exercise_id: 'shoulder_flexion',
      target_reps: 10,
      target_sets: 2,
      frequency: 'Once daily',
      notes: 'Raise arm in front of you smoothly without arching your back.',
      status: 'active',
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      updated_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: 'demo-rx-3',
      patient_id: 'demo-patient',
      physio_id: 'demo-physio',
      exercise_id: 'knee_extension',
      target_reps: 12,
      target_sets: 3,
      frequency: 'Twice daily',
      notes: 'Sit tall in the chair and pause for 1 second at the top of the kick.',
      status: 'active',
      created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
      updated_at: new Date(Date.now() - 86400000 * 1).toISOString(),
    },
  ],
}

export class DemoBackend implements DataBackend {
  readonly mode = 'demo' as const
  private listeners = new Set<() => void>()

  private load(): DemoDb {
    const raw = localStorage.getItem(KEY)
    if (!raw) return structuredClone(SEED)
    try {
      const parsed = JSON.parse(raw) as DemoDb
      if (!Array.isArray(parsed.users)) parsed.users = []
      // Ensure default demo users are always available
      for (const seedUser of SEED.users) {
        if (!parsed.users.some((u) => u.email === seedUser.email)) {
          parsed.users.push(seedUser)
        }
      }
      return parsed
    } catch {
      return structuredClone(SEED)
    }
  }

  private save(db: DemoDb) {
    localStorage.setItem(KEY, JSON.stringify(db))
  }

  private requireUser(): Profile {
    const id = localStorage.getItem(CURRENT)
    const user = this.load().users.find((u) => u.id === id)
    if (!user) throw new Error('Not signed in')
    return strip(user)
  }

  private emit() {
    this.listeners.forEach((cb) => cb())
  }

  async listAvailablePhysiotherapists(): Promise<PhysiotherapistDirectoryEntry[]> {
    return this.load().users.filter((u) => u.role === 'physio').map((u) => ({
      id: u.id, full_name: u.full_name, email: u.email, qualification: u.physio_details?.qualification ?? 'Physiotherapist',
      specialization: u.physio_details?.specialization ?? 'General physiotherapy',
      experience_years: Number(u.physio_details?.experienceYears ?? 0),
      biography: u.physio_details?.biography ?? null,
      professional_registration: u.physio_details?.registration ?? null,
    }))
  }

  async getMyPhysiotherapist(): Promise<PhysiotherapistDirectoryEntry | null> {
    const user = this.requireUser()
    if (user.role !== 'patient') return null
    const db = this.load()
    const selected = (user.patient_details as (typeof user.patient_details & { selectedPhysioId?: string }) | undefined)?.selectedPhysioId
    if (!selected) return null
    const physio = db.users.find((u) => u.id === selected && u.role === 'physio')
    if (!physio) return null
    return {
      id: physio.id,
      full_name: physio.full_name,
      email: physio.email,
      qualification: physio.physio_details?.qualification ?? 'Physiotherapist',
      specialization: physio.physio_details?.specialization ?? 'General physiotherapy',
      experience_years: Number(physio.physio_details?.experienceYears ?? 0),
      biography: physio.physio_details?.biography ?? null,
      professional_registration: physio.physio_details?.registration ?? null,
      assignment_status: 'active',
    }
  }

  async getCurrentProfile() {
    try {
      return this.requireUser()
    } catch {
      return null
    }
  }

  onAuthChange(cb: () => void) {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }

  async signIn(email: string, password: string) {
    const normalized = email.trim().toLowerCase()
    const db = this.load()
    const user = db.users.find((u) => u.email === normalized && u.password === password)
    if (!user) {
      const exists = db.users.some((u) => u.email === normalized)
      if (exists) {
        throw new Error('Incorrect password. Please try again.')
      } else {
        throw new Error('No account found with this email. Please check your email or create an account.')
      }
    }
    localStorage.setItem(CURRENT, user.id)
    this.emit()
  }

  async signUp(email: string, password: string, fullName: string, role: Role, details?: RegistrationDetails) {
    const db = this.load()
    const normalized = email.trim().toLowerCase()
    if (db.users.some((u) => u.email === normalized)) throw new Error('An account with this email already exists')
    const storedRole: Role = role === 'physio' ? 'physio' : 'patient'
    const user: Profile & { password: string } = {
      id: uid(),
      email: normalized,
      full_name: fullName,
      role: storedRole,
      password,
      ...(details?.patientDetails ? { patient_details: details.patientDetails } : {}),
      ...(details?.physioDetails ? { physio_details: details.physioDetails } : {}),
    }
    db.users.push(user)
    this.save(db)
    localStorage.setItem(CURRENT, user.id)
    this.emit()
    return { needsConfirmation: false }
  }

  async verifySignupOtp(_email: string, _token: string): Promise<Role> {
    void _email
    void _token
    throw new Error('Email OTP verification is unavailable in demo mode. Configure Supabase Auth to verify real email addresses.')
  }

  async resendSignupOtp(_email: string): Promise<void> {
    void _email
    throw new Error('Email OTP delivery is unavailable in demo mode. Configure Supabase Auth to send real verification emails.')
  }

  async signOut() {
    localStorage.removeItem(CURRENT)
    this.emit()
  }

  async saveSession(session: NewSession, reps: NewRep[]) {
    const user = this.requireUser()
    const db = this.load()
    const record: SessionRecord = { ...session, id: uid(), patient_id: user.id }
    db.sessions.push(record)
    const now = new Date().toISOString()
    for (const r of reps) {
      db.reps.push({
        ...r,
        frames: r.needs_review ? r.frames : null,
        id: uid(),
        session_id: record.id,
        patient_id: user.id,
        review_status: r.needs_review ? 'pending' : 'not_required',
        assigned_physio_id: (user.patient_details as (typeof user.patient_details & { selectedPhysioId?: string }) | undefined)?.selectedPhysioId ?? 'demo-physio',
        created_at: now,
        review: null,
      })
    }
    this.save(db)
    return record
  }

  async updateSessionVideoPath(sessionId: string, videoStoragePath: string): Promise<void> {
    const user = this.requireUser()
    const db = this.load()
    const session = db.sessions.find((item) => item.id === sessionId && item.patient_id === user.id)
    if (!session) throw new Error('Session not found')
    session.video_storage_path = videoStoragePath
    this.save(db)
  }

  async listMySessions() {
    const user = this.requireUser()
    return this.load()
      .sessions.filter((s) => s.patient_id === user.id)
      .sort((a, b) => b.started_at.localeCompare(a.started_at))
  }

  async listMyReviews(): Promise<PatientSessionReview[]> {
    const user = this.requireUser()
    const db = this.load()
    const sessions = db.sessions
      .filter((s) => s.patient_id === user.id)
      .sort((a, b) => b.started_at.localeCompare(a.started_at))

    return sessions.map((session) => {
      const sessionReps = db.reps.filter((r) => r.session_id === session.id)
      const reviews: PatientReviewRecord[] = []
      let hasPending = false
      let hasReviewed = false

      for (const rep of sessionReps) {
        if (rep.review) {
          hasReviewed = true
          reviews.push({
            repId: rep.id,
            repIndex: rep.rep_index,
            verdict: rep.review.verdict,
            comment: rep.review.comment,
            createdAt: rep.review.created_at,
          })
        } else if (rep.needs_review && rep.review_status === 'pending') {
          hasPending = true
        }
      }

      const status: 'reviewed' | 'pending' | 'not_required' = hasReviewed
        ? 'reviewed'
        : hasPending
        ? 'pending'
        : 'not_required'

      return {
        session,
        status,
        reviews,
      }
    })
  }

  async getSession(id: string) {
    const user = this.requireUser()
    const db = this.load()
    const session = db.sessions.find((s) => s.id === id)
    if (!session || (session.patient_id !== user.id && user.role !== 'physio')) throw new Error('Session not found')
    const reps = db.reps.filter((r) => r.session_id === id).sort((a, b) => a.rep_index - b.rep_index)
    return { session, reps }
  }

  async listAssignedSessions(): Promise<AssignedSessionItem[]> {
    const physio = this.requirePhysio()
    const db = this.load()
    const patients = db.users.filter((u) => u.role === 'patient' &&
      (((u.patient_details as (typeof u.patient_details & { selectedPhysioId?: string }) | undefined)?.selectedPhysioId ?? 'demo-physio') === physio.id))
    const patientById = new Map(patients.map((p) => [p.id, strip(p)]))
    return db.sessions.filter((session) => patientById.has(session.patient_id))
      .sort((a, b) => b.started_at.localeCompare(a.started_at))
      .map((session) => {
        const sessionReps = db.reps.filter((r) => r.session_id === session.id)
        return {
          session,
          patient: patientById.get(session.patient_id)!,
          pendingReviews: countPendingReviews(sessionReps),
          reviewedReps: countCompletedReviews(sessionReps),
          reviewStatus: sessionReviewStatus(sessionReps),
          hasVideo: Boolean(session.video_storage_path),
        }
      })
  }

  async listAssignedPatients(): Promise<AssignedPatient[]> {
    const physio = this.requirePhysio()
    const db = this.load()
    const patients = db.users.filter((u) => u.role === 'patient' &&
      (((u.patient_details as (typeof u.patient_details & { selectedPhysioId?: string }) | undefined)?.selectedPhysioId ?? 'demo-physio') === physio.id))

    return patients.map((p) => {
      const patientSessions = db.sessions.filter((s) => s.patient_id === p.id).sort((a, b) => b.started_at.localeCompare(a.started_at))
      const patientReps = db.reps.filter((r) => r.patient_id === p.id)
      const pendingReviews = countPendingReviews(patientReps)
      const reviewedReps = countCompletedReviews(patientReps)
      const lastActivity = patientSessions[0]?.started_at ?? null

      let status: AssignedPatient['status'] = 'no_sessions'
      if (pendingReviews > 0) status = 'needs_review'
      else if (patientSessions.length > 0) status = 'up_to_date'

      const pd = p.patient_details
      return {
        id: p.id,
        full_name: p.full_name || 'Patient',
        email: p.email ?? null,
        assigned_at: new Date().toISOString(),
        injury_location: pd?.injuryLocation,
        injury_type: pd?.injuryType,
        duration: pd?.duration,
        movement_limitations: pd?.movementLimitations ? [pd.movementLimitations] : undefined,
        total_sessions: patientSessions.length,
        pending_reviews: pendingReviews,
        reviewed_reps: reviewedReps,
        last_activity: lastActivity,
        status,
      }
    })
  }

  async getPatientDetail(patientId: string): Promise<PatientProfileDetail> {
    this.requirePhysio()
    const db = this.load()
    const patientUser = db.users.find((u) => u.id === patientId)
    if (!patientUser) throw new Error('Patient not found')

    const patientSessions = db.sessions.filter((s) => s.patient_id === patientId).sort((a, b) => b.started_at.localeCompare(a.started_at))
    const patientReps = db.reps.filter((r) => r.patient_id === patientId)

    const repsBySession = new Map<string, RepRecord[]>()
    for (const r of patientReps) {
      const list = repsBySession.get(r.session_id) ?? []
      list.push(r)
      repsBySession.set(r.session_id, list)
    }

    let totalRepsCount = 0
    let correctRepsCount = 0
    const reviewsList: PatientProfileDetail['reviews'] = []

    const formattedSessions = patientSessions.map((session) => {
      const sessionReps = repsBySession.get(session.id) ?? []
      totalRepsCount += session.total_reps || sessionReps.length
      correctRepsCount += session.correct_reps || sessionReps.filter((r) => r.is_correct).length

      for (const sessionRep of sessionReps) {
        if (sessionRep.review) {
          reviewsList.push({
            repId: sessionRep.id,
            repIndex: sessionRep.rep_index,
            exercise: session.exercise || 'Bicep curl',
            verdict: sessionRep.review.verdict,
            comment: sessionRep.review.comment,
            createdAt: sessionRep.review.created_at,
          })
        }
      }

      const status = sessionReviewStatus(sessionReps)

      return {
        session,
        reps: sessionReps,
        status,
      }
    })

    const pendingCount = countPendingReviews(patientReps)
    const reviewedCount = countCompletedReviews(patientReps)

    let status: AssignedPatient['status'] = 'no_sessions'
    if (pendingCount > 0) status = 'needs_review'
    else if (patientSessions.length > 0) status = 'up_to_date'

    const pd = patientUser.patient_details
    const assignedPatient: AssignedPatient = {
      id: patientId,
      full_name: patientUser.full_name || 'Patient',
      email: patientUser.email ?? null,
      assigned_at: new Date().toISOString(),
      injury_location: pd?.injuryLocation,
      injury_type: pd?.injuryType,
      duration: pd?.duration,
      movement_limitations: pd?.movementLimitations ? [pd.movementLimitations] : undefined,
      total_sessions: patientSessions.length,
      pending_reviews: pendingCount,
      reviewed_reps: reviewedCount,
      last_activity: patientSessions[0]?.started_at ?? null,
      status,
    }

    return {
      patient: assignedPatient,
      sessions: formattedSessions,
      reviews: reviewsList.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      progress: {
        totalSessions: patientSessions.length,
        totalReps: totalRepsCount,
        avgAccuracy: totalRepsCount > 0 ? Math.round((correctRepsCount / totalRepsCount) * 100) : 0,
        sessionDates: patientSessions.map((s) => s.started_at),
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
        patientName: patient.full_name || 'Patient',
        exercise: session.exercise || 'Bicep curl',
        verdict: (rep.review?.verdict ?? 'correct') as Verdict,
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

  async listReviewQueue(status: 'pending' | 'reviewed') {
    const physio = this.requirePhysio()
    const db = this.load()
    const assignedPatientIds = new Set(
      db.users
        .filter((u) => u.role === 'patient' &&
          (((u.patient_details as (typeof u.patient_details & { selectedPhysioId?: string }) | undefined)?.selectedPhysioId ?? 'demo-physio') === physio.id))
        .map((u) => u.id)
    )
    return db.reps
      .filter((r) => r.needs_review && assignedPatientIds.has(r.patient_id) && (status === 'pending' ? isRepPendingReview(r) : isRepReviewed(r)))
      .sort((a, b) => (status === 'pending' ? 1 : -1) * a.created_at.localeCompare(b.created_at))
      .map((r) => this.queueItem(db, r))
  }

  async getQueueItem(repId: string) {
    this.requirePhysio()
    const db = this.load()
    const rep = db.reps.find((r) => r.id === repId && r.needs_review)
    if (!rep) throw new Error('Rep not found')
    return this.queueItem(db, rep)
  }

  async submitReview(repId: string, verdict: Verdict, comment: string) {
    const physio = this.requirePhysio()
    const db = this.load()
    const rep = db.reps.find((r) => r.id === repId && r.needs_review)
    if (!rep) throw new Error('Rep not found')
    if (rep.review) throw new Error('This rep has already been reviewed')
    rep.review = { id: uid(), rep_id: repId, physio_id: physio.id, verdict, comment, created_at: new Date().toISOString() }
    rep.review_status = 'reviewed'
    this.save(db)
  }

  private requirePhysio() {
    const user = this.requireUser()
    if (user.role !== 'physio') throw new Error('Only physiotherapists can review reps')
    return user
  }

  private queueItem(db: DemoDb, rep: RepRecord): QueueItem {
    const session = db.sessions.find((s) => s.id === rep.session_id) || {
      id: rep.session_id,
      patient_id: rep.patient_id,
      exercise: 'bicep-curl',
      side: 'right',
      confidence_threshold: 0.6,
      started_at: rep.created_at,
      ended_at: rep.created_at,
      total_reps: 0,
      correct_reps: 0,
      flagged_reps: 0,
      avg_confidence: null,
      tips: [],
      video_storage_path: null,
    }
    const patientUser = db.users.find((u) => u.id === rep.patient_id)
    const patient: Profile = patientUser
      ? strip(patientUser)
      : {
          id: rep.patient_id,
          email: null,
          full_name: 'Name not provided',
          role: 'patient',
        }
    return { rep, session, patient }
  }

  async listPrescriptions(patientId?: string): Promise<ExercisePrescription[]> {
    const user = this.requireUser()
    const db = this.load()
    const targetId = patientId || user.id
    const list = db.prescriptions || SEED.prescriptions || []
    return list
      .filter((p) => p.patient_id === targetId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  }

  async savePrescription(
    prescription: Omit<ExercisePrescription, 'id' | 'created_at' | 'updated_at'>,
  ): Promise<ExercisePrescription> {
    const db = this.load()
    if (!db.prescriptions) {
      db.prescriptions = [...(SEED.prescriptions ?? [])]
    }

    const now = new Date().toISOString()
    const newRx: ExercisePrescription = {
      ...prescription,
      id: uid(),
      created_at: now,
      updated_at: now,
    }
    db.prescriptions.unshift(newRx)
    this.save(db)
    this.emit()
    return newRx
  }

  async updatePrescriptionStatus(
    prescriptionId: string,
    status: 'active' | 'discontinued',
  ): Promise<void> {
    const db = this.load()
    if (!db.prescriptions) {
      db.prescriptions = [...(SEED.prescriptions ?? [])]
    }
    const rx = db.prescriptions.find((p) => p.id === prescriptionId)
    if (!rx) throw new Error('Prescription not found')
    rx.status = status
    rx.updated_at = new Date().toISOString()
    this.save(db)
    this.emit()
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
    const user = this.requireUser()
    const db = this.load()
    const target = db.users.find((u) => u.id === user.id)
    if (!target) throw new Error('User not found')
    if (data.full_name?.trim()) target.full_name = data.full_name.trim()
    target.patient_details = {
      ...(target.patient_details || {}),
      ...(data.age !== undefined ? { age: data.age } : {}),
      ...(data.injuryLocation !== undefined ? { injuryLocation: data.injuryLocation } : {}),
      ...(data.injuryType !== undefined ? { injuryType: data.injuryType } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.duration !== undefined ? { duration: data.duration } : {}),
      ...(data.movementLimitations !== undefined ? { movementLimitations: data.movementLimitations } : {}),
    }
    this.save(db)
    this.emit()
    return strip(target)
  }

  async updatePhysioProfile(data: {
    full_name?: string
    qualification?: string
    specialization?: string
    experienceYears?: number
    biography?: string
    registration?: string
  }): Promise<Profile> {
    const user = this.requireUser()
    const db = this.load()
    const target = db.users.find((u) => u.id === user.id)
    if (!target) throw new Error('User not found')
    if (data.full_name?.trim()) target.full_name = data.full_name.trim()
    target.physio_details = {
      ...(target.physio_details || {}),
      ...(data.qualification !== undefined ? { qualification: data.qualification } : {}),
      ...(data.specialization !== undefined ? { specialization: data.specialization } : {}),
      ...(data.experienceYears !== undefined ? { experienceYears: data.experienceYears } : {}),
      ...(data.biography !== undefined ? { biography: data.biography } : {}),
      ...(data.registration !== undefined ? { registration: data.registration } : {}),
    }
    this.save(db)
    this.emit()
    return strip(target)
  }
}

function strip(user: Profile & { password?: string }): Profile {
  const { password: _pw, ...profile } = user
  void _pw
  return profile
}
