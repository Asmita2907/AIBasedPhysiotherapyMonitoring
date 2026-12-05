import type { Feedback, RepFrame, RepMetrics, Side } from '../exercise/types'

export type Role = 'patient' | 'physio'
export type ReviewStatus = 'not_required' | 'pending' | 'reviewed'
export type Verdict = 'correct' | 'incorrect'

export interface PatientDetails {
  age?: number | null
  injuryLocation?: string
  injuryType?: string
  description?: string
  duration?: string
  movementLimitations?: string
  selectedPhysioId?: string
}

export interface PhysioDetails {
  qualification?: string
  specialization?: string
  experienceYears?: string | number
  biography?: string
  registration?: string
}

export interface PhysiotherapistDirectoryEntry {
  id: string
  full_name: string
  email: string | null
  qualification: string
  specialization: string
  experience_years: number
  biography: string | null
  professional_registration: string | null
  assignment_status?: string
}

export interface RegistrationDetails {
  patientDetails?: PatientDetails
  physioDetails?: PhysioDetails
}

export interface Profile {
  id: string
  email: string | null
  full_name: string
  role: Role
  patient_details?: PatientDetails
  physio_details?: PhysioDetails
}

export interface SessionRecord {
  id: string
  patient_id: string
  exercise: string
  side: Side
  confidence_threshold: number
  started_at: string
  ended_at: string
  total_reps: number
  correct_reps: number
  flagged_reps: number
  avg_confidence: number | null
  tips: string[]
  video_storage_path: string | null
}

export interface ReviewRecord {
  id: string
  rep_id: string
  physio_id: string
  verdict: Verdict
  comment: string
  created_at: string
}

export interface RepRecord {
  id: string
  session_id: string
  patient_id: string
  rep_index: number
  is_correct: boolean
  confidence: number
  needs_review: boolean
  feedback: Feedback[]
  metrics: RepMetrics
  frames: RepFrame[] | null
  review_status: ReviewStatus
  assigned_physio_id: string | null
  created_at: string
  review: ReviewRecord | null
}

export type NewSession = Omit<SessionRecord, 'id' | 'patient_id'>
export type NewRep = Pick<RepRecord, 'rep_index' | 'is_correct' | 'confidence' | 'needs_review' | 'feedback' | 'metrics' | 'frames'>

export interface AssignedSessionItem {
  session: SessionRecord
  patient: Profile
  pendingReviews: number
  reviewedReps: number
  reviewStatus: 'reviewed' | 'pending' | 'not_required'
  hasVideo: boolean
}

export interface PatientReviewRecord {
  repId: string
  repIndex: number
  verdict: Verdict
  comment: string
  createdAt: string
  physioName?: string
}

export interface PatientSessionReview {
  session: SessionRecord
  status: 'reviewed' | 'pending' | 'not_required'
  reviews: PatientReviewRecord[]
  videoUrl?: string | null
}

export interface AssignedPatient {
  id: string
  full_name: string
  email: string | null
  age?: number | null
  assigned_at: string
  injury_location?: string
  injury_type?: string
  description?: string
  duration?: string
  movement_limitations?: string[]
  total_sessions: number
  pending_reviews: number
  reviewed_reps: number
  last_activity: string | null
  status: 'needs_review' | 'up_to_date' | 'no_sessions'
}

export interface PhysioDashboardStats {
  totalPatients: number
  activePatients: number
  pendingReviews: number
  completedReviews: number
  totalSessions: number
  recentActivity: AssignedSessionItem[]
  recentReviews: {
    repId: string
    repIndex: number
    patientName: string
    exercise: string
    verdict: Verdict
    comment: string
    reviewedAt: string
  }[]
}

export interface PatientProfileDetail {
  patient: AssignedPatient
  sessions: {
    session: SessionRecord
    reps: RepRecord[]
    status: 'reviewed' | 'pending' | 'not_required'
    videoUrl?: string | null
  }[]
  reviews: {
    repId: string
    repIndex: number
    exercise: string
    verdict: Verdict
    comment: string
    createdAt: string
  }[]
  progress: {
    totalSessions: number
    totalReps: number
    avgAccuracy: number
    sessionDates: string[]
  }
}

export interface ExercisePrescription {
  id: string
  patient_id: string
  physio_id: string
  exercise_id: string
  target_reps: number
  target_sets: number
  frequency: string
  notes?: string
  status: 'active' | 'discontinued'
  created_at: string
  updated_at: string
}

export interface QueueItem {
  rep: RepRecord
  session: SessionRecord
  patient: Profile
}

export interface DataBackend {
  readonly mode: 'supabase' | 'demo'
  getCurrentProfile(): Promise<Profile | null>
  listAvailablePhysiotherapists(): Promise<PhysiotherapistDirectoryEntry[]>
  getMyPhysiotherapist(): Promise<PhysiotherapistDirectoryEntry | null>
  onAuthChange(cb: () => void): () => void
  signIn(email: string, password: string): Promise<void>
  signUp(email: string, password: string, fullName: string, role: Role, details?: RegistrationDetails): Promise<{ needsConfirmation: boolean }>
  verifySignupOtp(email: string, token: string): Promise<Role>
  resendSignupOtp(email: string): Promise<void>
  signOut(): Promise<void>
  saveSession(session: NewSession, reps: NewRep[]): Promise<SessionRecord>
  updateSessionVideoPath(sessionId: string, videoStoragePath: string): Promise<void>
  listMySessions(): Promise<SessionRecord[]>
  listMyReviews(): Promise<PatientSessionReview[]>
  getSession(id: string): Promise<{ session: SessionRecord; reps: RepRecord[] }>
  listAssignedSessions(): Promise<AssignedSessionItem[]>
  listAssignedPatients(): Promise<AssignedPatient[]>
  getPatientDetail(patientId: string): Promise<PatientProfileDetail>
  getPhysioDashboardStats(): Promise<PhysioDashboardStats>
  listReviewQueue(status: 'pending' | 'reviewed'): Promise<QueueItem[]>
  getQueueItem(repId: string): Promise<QueueItem>
  submitReview(repId: string, verdict: Verdict, comment: string): Promise<void>
  listPrescriptions(patientId?: string): Promise<ExercisePrescription[]>
  savePrescription(prescription: Omit<ExercisePrescription, 'id' | 'created_at' | 'updated_at'>): Promise<ExercisePrescription>
  updatePrescriptionStatus(prescriptionId: string, status: 'active' | 'discontinued'): Promise<void>
  updatePatientProfile(data: {
    full_name?: string
    age?: number | null
    injuryLocation?: string
    injuryType?: string
    description?: string
    duration?: string
    movementLimitations?: string
  }): Promise<Profile>
  updatePhysioProfile(data: {
    full_name?: string
    qualification?: string
    specialization?: string
    experienceYears?: number
    biography?: string
    registration?: string
  }): Promise<Profile>
}
