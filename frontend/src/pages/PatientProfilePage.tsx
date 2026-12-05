import { useEffect, useState, useCallback } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Calendar,
  CheckCircle,
  Clock,
  Dumbbell,
  Activity,
  Video,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Plus,
  FileText,
} from 'lucide-react'
import {
  backend,
  type PatientProfileDetail,
  type RepRecord,
  type Verdict,
  type ExercisePrescription,
} from '../data'
import { EXERCISE_CATALOG, getExerciseById } from '../exercise/catalog'
import { pct, formatExerciseName, formatPatientName } from './format'
import { getVideoUrl } from '../utils/supabaseStorage'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Input from '../components/ui/Input'
import Badge from '../components/ui/Badge'
import EmptyState from '../components/ui/EmptyState'
import Modal from '../components/ui/Modal'

export default function PatientProfilePage() {
  const { patientId } = useParams<{ patientId: string }>()
  const [data, setData] = useState<PatientProfileDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sessionFilter, setSessionFilter] = useState<'all' | 'pending' | 'reviewed' | 'video'>('all')
  const [activeTab, setActiveTab] = useState<'sessions' | 'prescriptions' | 'progress' | 'reviews'>('sessions')

  // Expanded session IDs
  const [expandedSessions, setExpandedSessions] = useState<Record<string, boolean>>({})
  // Video URLs per session
  const [videos, setVideos] = useState<Record<string, string>>({})
  // Active rep review state
  const [reviewingRepId, setReviewingRepId] = useState<string | null>(null)
  const [verdict, setVerdict] = useState<Verdict | ''>('')
  const [comment, setComment] = useState('')
  const [submittingReview, setSubmittingReview] = useState(false)
  const [reviewError, setReviewError] = useState('')
  const [reviewSuccess, setReviewSuccess] = useState('')

  // Prescriptions state
  const [prescriptions, setPrescriptions] = useState<ExercisePrescription[]>([])
  const [prescriptionsLoading, setPrescriptionsLoading] = useState(true)
  const [showPrescribeModal, setShowPrescribeModal] = useState(false)
  const [selectedExerciseId, setSelectedExerciseId] = useState(EXERCISE_CATALOG[0].id)
  const [targetReps, setTargetReps] = useState(10)
  const [targetSets, setTargetSets] = useState(3)
  const [frequency, setFrequency] = useState('Once daily')
  const [rxNotes, setRxNotes] = useState('')
  const [savingRx, setSavingRx] = useState(false)
  const [rxMsg, setRxMsg] = useState('')
  const [rxErrMsg, setRxErrMsg] = useState('')

  const loadSessionVideo = useCallback(async (sessionId: string, storagePath: string) => {
    if (videos[sessionId]) return
    try {
      const url = await getVideoUrl(storagePath)
      if (url) {
        setVideos((prev) => ({ ...prev, [sessionId]: url }))
      }
    } catch (err) {
      console.error('Failed to load session video:', err)
    }
  }, [videos])

  const loadPatient = useCallback(async () => {
    if (!patientId) return
    setLoading(true)
    setError('')
    try {
      const [detail, rxList] = await Promise.all([
        backend.getPatientDetail(patientId),
        backend.listPrescriptions(patientId).catch(() => []),
      ])
      setData(detail)
      setPrescriptions(rxList)
      setPrescriptionsLoading(false)

      // Auto-expand the first session if present
      if (detail.sessions.length > 0) {
        const first = detail.sessions[0].session
        setExpandedSessions((prev) => ({ ...prev, [first.id]: true }))
        if (first.video_storage_path) {
          void loadSessionVideo(first.id, first.video_storage_path)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load patient profile.')
    } finally {
      setLoading(false)
    }
  }, [patientId, loadSessionVideo])

  useEffect(() => {
    void loadPatient()
  }, [loadPatient])

  const toggleSessionExpand = (sessionId: string, videoPath?: string | null) => {
    setExpandedSessions((prev) => {
      const next = !prev[sessionId]
      if (next && videoPath) {
        void loadSessionVideo(sessionId, videoPath)
      }
      return { ...prev, [sessionId]: next }
    })
  }

  const handleStartReview = (rep: RepRecord) => {
    setReviewingRepId(rep.id)
    setVerdict(rep.review?.verdict ?? (rep.is_correct ? 'correct' : 'incorrect'))
    setComment(rep.review?.comment ?? '')
    setReviewError('')
    setReviewSuccess('')
  }

  const handleSaveReview = async (repId: string) => {
    if (!verdict) {
      setReviewError('Please select a clinical verdict (Approved or Correction Required).')
      return
    }

    setSubmittingReview(true)
    setReviewError('')
    try {
      await backend.submitReview(repId, verdict as Verdict, comment.trim())
      setReviewSuccess('Review saved successfully and published to the patient portal.')
      setReviewingRepId(null)
      await loadPatient()
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Failed to save review. Please retry.')
    } finally {
      setSubmittingReview(false)
    }
  }

  const handleSavePrescription = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!patientId) return
    setSavingRx(true)
    setRxErrMsg('')
    setRxMsg('')
    try {
      await backend.savePrescription({
        patient_id: patientId,
        physio_id: '',
        exercise_id: selectedExerciseId,
        target_reps: targetReps,
        target_sets: targetSets,
        frequency,
        notes: rxNotes.trim(),
        status: 'active',
      })
      setRxMsg('Exercise prescription saved successfully.')
      setShowPrescribeModal(false)
      setRxNotes('')
      await loadPatient()
    } catch (err) {
      setRxErrMsg(err instanceof Error ? err.message : 'Could not save prescription.')
    } finally {
      setSavingRx(false)
    }
  }

  const handleTogglePrescriptionStatus = async (rxId: string, currentStatus: 'active' | 'discontinued') => {
    const newStatus = currentStatus === 'active' ? 'discontinued' : 'active'
    try {
      await backend.updatePrescriptionStatus(rxId, newStatus)
      await loadPatient()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not update prescription status.')
    }
  }

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12 text-center text-sm text-[#64756E]">
        Loading patient clinical dossier...
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <Link to="/physio-dashboard" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B52] hover:underline mb-4">
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>
        <Card variant="bordered" className="p-6 bg-[#FDF2F2] border-[#C44545]/25">
          <p className="text-[#C44545] text-sm font-medium">{error || 'Patient profile not found or access unauthorized.'}</p>
        </Card>
      </div>
    )
  }

  const { patient, sessions, reviews, progress } = data

  const filteredSessions = sessions.filter((s) => {
    if (sessionFilter === 'pending') return s.status === 'pending'
    if (sessionFilter === 'reviewed') return s.status === 'reviewed'
    if (sessionFilter === 'video') return !!s.session.video_storage_path
    return true
  })

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Navigation & Patient Header */}
      <div>
        <Link
          to="/physio-dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64756E] hover:text-[#172B26] mb-3 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Clinician Dashboard
        </Link>

        <Card variant="bordered" className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#F2F8F5] border border-[#C3DFD5] flex items-center justify-center text-[#176B52] font-bold text-xl shrink-0">
                {formatPatientName(patient).charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-bold text-[#172B26]">{formatPatientName(patient)}</h1>
                  {patient.status === 'needs_review' ? (
                    <Badge variant="warning" size="sm" icon={<Clock className="w-3 h-3" />}>
                      Pending Review ({patient.pending_reviews})
                    </Badge>
                  ) : patient.status === 'up_to_date' ? (
                    <Badge variant="success" size="sm" icon={<CheckCircle className="w-3 h-3" />}>
                      Up to Date
                    </Badge>
                  ) : (
                    <Badge variant="neutral" size="sm">
                      No Workouts Yet
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-[#64756E] mt-1">
                  {patient.email || 'No email registered'} &middot; {patient.age ? `${patient.age} years old &middot; ` : ''}Assigned {new Date(patient.assigned_at).toLocaleDateString()}
                </p>
              </div>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setShowPrescribeModal(true)
                setRxErrMsg('')
                setRxMsg('')
              }}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Prescribe Exercise
            </Button>
          </div>
        </Card>
      </div>

      {/* Patient Medical Dossier Summary */}
      <Card variant="bordered" className="p-5">
        <h3 className="text-xs font-bold text-[#64756E] uppercase tracking-wider mb-3">
          Clinical Condition Profile
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2]">
            <span className="text-[#64756E] block text-[11px]">Injury Location</span>
            <span className="font-bold text-[#172B26] text-sm capitalize">{patient.injury_location || 'Not specified'}</span>
          </div>
          <div className="p-3 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2]">
            <span className="text-[#64756E] block text-[11px]">Condition Type</span>
            <span className="font-bold text-[#172B26] text-sm capitalize">{patient.injury_type || 'General Physiotherapy'}</span>
          </div>
          <div className="p-3 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2]">
            <span className="text-[#64756E] block text-[11px]">Duration</span>
            <span className="font-bold text-[#172B26] text-sm">{patient.duration?.replace(/_/g, ' ') || 'Not specified'}</span>
          </div>
          <div className="p-3 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2]">
            <span className="text-[#64756E] block text-[11px]">Patient Age</span>
            <span className="font-bold text-[#172B26] text-sm">{patient.age ? `${patient.age} years` : 'Not recorded'}</span>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-[#DFE8E2] grid md:grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-[#64756E] font-semibold block mb-1">Reported Movement Limitations:</span>
            <p className="p-2.5 rounded-lg bg-[#FAFDFB] border border-[#DFE8E2] text-[#172B26]">
              {patient.movement_limitations?.length ? patient.movement_limitations.join(', ') : 'None reported by patient.'}
            </p>
          </div>
          <div>
            <span className="text-[#64756E] font-semibold block mb-1">Clinical Background Notes:</span>
            <p className="p-2.5 rounded-lg bg-[#FAFDFB] border border-[#DFE8E2] text-[#172B26] leading-relaxed">
              {patient.description || 'No detailed symptoms description provided.'}
            </p>
          </div>
        </div>
      </Card>

      {/* Review Feedback Alert */}
      {reviewSuccess && (
        <div className="p-3.5 bg-[#EAF5EE] border border-[#23845D]/25 rounded-xl text-xs sm:text-sm text-[#23845D] font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-[#23845D]" />
            <span>{reviewSuccess}</span>
          </div>
          <button type="button" onClick={() => setReviewSuccess('')} className="font-bold">&times;</button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-[#DFE8E2] gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('sessions')}
          className={`pb-3 px-4 font-semibold text-sm flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'sessions'
              ? 'border-[#176B52] text-[#176B52]'
              : 'border-transparent text-[#64756E] hover:text-[#172B26]'
          }`}
        >
          <Dumbbell className="w-4 h-4" /> Exercise Sessions ({sessions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('prescriptions')}
          className={`pb-3 px-4 font-semibold text-sm flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'prescriptions'
              ? 'border-[#176B52] text-[#176B52]'
              : 'border-transparent text-[#64756E] hover:text-[#172B26]'
          }`}
        >
          <FileText className="w-4 h-4" /> Prescriptions ({prescriptions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('progress')}
          className={`pb-3 px-4 font-semibold text-sm flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'progress'
              ? 'border-[#176B52] text-[#176B52]'
              : 'border-transparent text-[#64756E] hover:text-[#172B26]'
          }`}
        >
          <Activity className="w-4 h-4" /> Progress Trends
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('reviews')}
          className={`pb-3 px-4 font-semibold text-sm flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'reviews'
              ? 'border-[#176B52] text-[#176B52]'
              : 'border-transparent text-[#64756E] hover:text-[#172B26]'
          }`}
        >
          <ShieldCheck className="w-4 h-4" /> Clinical Reviews ({reviews.length})
        </button>
      </div>

      {/* TAB 1: SESSIONS & REVIEWS */}
      {activeTab === 'sessions' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-[#DFE8E2]">
            <span className="text-xs font-bold text-[#64756E] uppercase tracking-wider">Filter Sessions:</span>
            <div className="flex bg-[#F2F8F5] p-1 rounded-lg text-xs font-semibold border border-[#DFE8E2]">
              <button
                type="button"
                onClick={() => setSessionFilter('all')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  sessionFilter === 'all' ? 'bg-white shadow-xs text-[#176B52]' : 'text-[#64756E] hover:text-[#172B26]'
                }`}
              >
                All ({sessions.length})
              </button>
              <button
                type="button"
                onClick={() => setSessionFilter('pending')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  sessionFilter === 'pending' ? 'bg-white shadow-xs text-[#B7791F]' : 'text-[#64756E] hover:text-[#172B26]'
                }`}
              >
                Pending Review ({sessions.filter((s) => s.status === 'pending').length})
              </button>
              <button
                type="button"
                onClick={() => setSessionFilter('reviewed')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  sessionFilter === 'reviewed' ? 'bg-white shadow-xs text-[#23845D]' : 'text-[#64756E] hover:text-[#172B26]'
                }`}
              >
                Reviewed ({sessions.filter((s) => s.status === 'reviewed').length})
              </button>
              <button
                type="button"
                onClick={() => setSessionFilter('video')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  sessionFilter === 'video' ? 'bg-white shadow-xs text-[#238A83]' : 'text-[#64756E] hover:text-[#172B26]'
                }`}
              >
                Video ({sessions.filter((s) => s.session.video_storage_path).length})
              </button>
            </div>
          </div>

          {filteredSessions.length === 0 ? (
            <EmptyState
              icon={<Dumbbell className="w-7 h-7" />}
              title="No Sessions Matching Filter"
              description="Patient workout records will appear here as they complete assigned exercises."
            />
          ) : (
            filteredSessions.map(({ session, reps, status }) => {
              const isExpanded = !!expandedSessions[session.id]
              const pendingRepsInSession = reps.filter((r) => r.needs_review && r.review_status === 'pending')
              const hasVideo = !!session.video_storage_path
              const videoUrl = videos[session.id]

              return (
                <Card key={session.id} variant="bordered" className="overflow-hidden">
                  <div
                    className="p-5 cursor-pointer bg-white hover:bg-[#FAFDFB] transition-colors flex flex-wrap items-center justify-between gap-4 border-b border-[#DFE8E2]"
                    onClick={() => toggleSessionExpand(session.id, session.video_storage_path)}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-[#172B26] text-base">
                          {formatExerciseName(session.exercise, session.side)}
                        </h3>
                        {status === 'reviewed' ? (
                          <Badge variant="success" size="sm">Fully Reviewed</Badge>
                        ) : status === 'pending' ? (
                          <Badge variant="warning" size="sm">
                            Needs Review ({pendingRepsInSession.length} reps)
                          </Badge>
                        ) : (
                          <Badge variant="neutral" size="sm">Routine Form</Badge>
                        )}
                      </div>
                      <p className="text-xs text-[#64756E] mt-0.5 flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(session.started_at).toLocaleDateString()} at {new Date(session.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {hasVideo && (
                          <span className="text-[#176B52] bg-[#F2F8F5] px-2 py-0.5 rounded text-[11px] font-semibold">
                            Video Recording Available
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-3 text-xs text-right">
                        <div>
                          <span className="text-[#64756E] block text-[10px]">Total Reps</span>
                          <span className="font-extrabold text-[#172B26] text-sm">{session.total_reps}</span>
                        </div>
                        <div>
                          <span className="text-[#64756E] block text-[10px]">AI Score</span>
                          <span className="font-extrabold text-[#238A83] text-sm">
                            {session.total_reps ? Math.round((session.correct_reps / session.total_reps) * 100) : 0}%
                          </span>
                        </div>
                        <div>
                          <span className="text-[#64756E] block text-[10px]">Flagged</span>
                          <span className="font-extrabold text-[#B7791F] text-sm">{session.flagged_reps}</span>
                        </div>
                      </div>
                      <div className="text-[#64756E]">
                        {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="p-6 bg-[#FAFDFB] border-t border-[#DFE8E2] space-y-6">
                      {hasVideo && (
                        <div className="bg-white p-4 rounded-xl border border-[#DFE8E2]">
                          <h4 className="text-xs font-bold text-[#172B26] uppercase tracking-wider mb-2 flex items-center gap-2">
                            <Video className="w-4 h-4 text-[#176B52]" /> Patient Video Recording
                          </h4>
                          {videoUrl ? (
                            <video controls className="w-full max-h-[360px] rounded-xl bg-black" src={videoUrl}>
                              Your browser does not support video playback.
                            </video>
                          ) : (
                            <p className="text-xs text-[#64756E]">Loading video...</p>
                          )}
                        </div>
                      )}

                      <div className="space-y-3">
                        <h4 className="text-xs font-bold text-[#64756E] uppercase tracking-wider">
                          Individual Repetitions &amp; In-Place Clinical Review
                        </h4>
                        {reps.map((rep) => {
                          const isReviewed = rep.review_status === 'reviewed' || !!rep.review
                          const isBeingReviewed = reviewingRepId === rep.id

                          return (
                            <div
                              key={rep.id}
                              className={`p-4 rounded-xl border bg-white ${
                                isReviewed
                                  ? 'border-[#23845D]/30'
                                  : rep.needs_review
                                  ? 'border-[#B7791F]/30 bg-[#FEF7ED]/20'
                                  : 'border-[#DFE8E2]'
                              }`}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3 pb-2 border-b border-[#DFE8E2]">
                                <div className="flex items-center gap-3">
                                  <span className="w-8 h-8 rounded-full bg-[#F2F8F5] text-[#176B52] font-bold text-xs flex items-center justify-center shrink-0">
                                    #{rep.rep_index}
                                  </span>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <Badge variant={rep.is_correct ? 'success' : 'error'} size="sm">
                                        {rep.is_correct ? 'AI: Correct' : 'AI: Fault'}
                                      </Badge>
                                      <span className="text-xs text-[#64756E]">
                                        Confidence: {pct(rep.confidence)}
                                      </span>
                                    </div>
                                    <p className="text-xs text-[#172B26] mt-0.5">
                                      {rep.feedback.map((f) => f.message).join(' • ') || 'Standard rep completed.'}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  {isReviewed ? (
                                    <Badge variant="success" size="sm">
                                      {rep.review?.verdict === 'correct' ? 'Clinically Approved' : 'Correction Required'}
                                    </Badge>
                                  ) : (
                                    <Badge variant="warning" size="sm">Awaiting Review</Badge>
                                  )}
                                  {!isBeingReviewed && (
                                    <Button
                                      variant={isReviewed ? 'outline' : 'primary'}
                                      size="sm"
                                      onClick={() => handleStartReview(rep)}
                                    >
                                      {isReviewed ? 'Update Review' : 'Review Rep'}
                                    </Button>
                                  )}
                                </div>
                              </div>

                              {isReviewed && !isBeingReviewed && rep.review && (
                                <div className="mt-2.5 p-3 bg-[#EAF5EE] border border-[#23845D]/25 rounded-lg text-xs">
                                  <span className="font-bold text-[#23845D] uppercase text-[10px] block">
                                    Published Guidance:
                                  </span>
                                  <p className="text-[#172B26] italic mt-0.5">"{rep.review.comment || 'Verified.'}"</p>
                                </div>
                              )}

                              {isBeingReviewed && (
                                <div className="mt-4 p-4 bg-white border-2 border-[#176B52] rounded-xl space-y-3">
                                  <h5 className="font-bold text-xs text-[#172B26] uppercase tracking-wider">
                                    Submit Review for Rep #{rep.rep_index}
                                  </h5>

                                  {reviewError && (
                                    <div className="p-2 bg-[#FDF2F2] text-[#C44545] text-xs rounded border border-[#C44545]/25">
                                      {reviewError}
                                    </div>
                                  )}

                                  <div className="flex gap-3">
                                    <label className={`flex-1 flex items-center gap-2 p-2.5 rounded-lg border text-xs font-bold cursor-pointer ${
                                      verdict === 'correct'
                                        ? 'border-[#23845D] bg-[#EAF5EE] text-[#23845D]'
                                        : 'border-[#DFE8E2] text-[#172B26]'
                                    }`}>
                                      <input
                                        type="radio"
                                        name={`verdict-${rep.id}`}
                                        value="correct"
                                        checked={verdict === 'correct'}
                                        onChange={() => setVerdict('correct')}
                                      />
                                      ✓ Approved Form
                                    </label>
                                    <label className={`flex-1 flex items-center gap-2 p-2.5 rounded-lg border text-xs font-bold cursor-pointer ${
                                      verdict === 'incorrect'
                                        ? 'border-[#C44545] bg-[#FDF2F2] text-[#C44545]'
                                        : 'border-[#DFE8E2] text-[#172B26]'
                                    }`}>
                                      <input
                                        type="radio"
                                        name={`verdict-${rep.id}`}
                                        value="incorrect"
                                        checked={verdict === 'incorrect'}
                                        onChange={() => setVerdict('incorrect')}
                                      />
                                      ⚠ Needs Correction
                                    </label>
                                  </div>

                                  <textarea
                                    value={comment}
                                    onChange={(e) => setComment(e.target.value)}
                                    rows={2}
                                    placeholder="Enter clinical advice for this movement..."
                                    className="w-full text-xs p-2.5 border border-[#DFE8E2] rounded-lg focus:outline-none focus:border-[#176B52]"
                                  />

                                  <div className="flex justify-end gap-2">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setReviewingRepId(null)}
                                      disabled={submittingReview}
                                    >
                                      Cancel
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="primary"
                                      size="sm"
                                      onClick={() => handleSaveReview(rep.id)}
                                      loading={submittingReview}
                                      disabled={submittingReview || !verdict}
                                    >
                                      Save Review
                                    </Button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </Card>
              )
            })
          )}
        </div>
      )}

      {/* TAB 2: EXERCISE PRESCRIPTIONS */}
      {activeTab === 'prescriptions' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-[#172B26]">Active Exercise Prescriptions</h3>
              <p className="text-xs text-[#64756E]">Customized rehabilitation targets for {formatPatientName(patient)}</p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setShowPrescribeModal(true)
                setRxErrMsg('')
                setRxMsg('')
              }}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              Prescribe Exercise
            </Button>
          </div>

          {rxMsg && (
            <div className="p-3.5 bg-[#EAF5EE] border border-[#23845D]/25 rounded-xl text-xs sm:text-sm text-[#23845D] font-medium flex items-center justify-between">
              <span>{rxMsg}</span>
              <button type="button" onClick={() => setRxMsg('')} className="font-bold">&times;</button>
            </div>
          )}

          {prescriptionsLoading && <p className="text-xs text-[#64756E]">Loading prescriptions...</p>}

          {!prescriptionsLoading && prescriptions.length === 0 && (
            <EmptyState
              icon={<FileText className="w-7 h-7" />}
              title="No Exercises Prescribed"
              description={`Create a personalized rehabilitation plan for ${formatPatientName(patient)} by prescribing specific movements from the exercise catalog.`}
              action={
                <Button variant="primary" size="sm" onClick={() => setShowPrescribeModal(true)}>
                  Prescribe First Exercise
                </Button>
              }
            />
          )}

          {!prescriptionsLoading && prescriptions.length > 0 && (
            <div className="grid md:grid-cols-2 gap-6">
              {prescriptions.map((rx) => {
                const ex = getExerciseById(rx.exercise_id)
                const exName = ex?.name || formatExerciseName(rx.exercise_id)
                const isActive = rx.status === 'active'
                const completedSessions = sessions.filter((s) => s.session.exercise === rx.exercise_id).length

                return (
                  <Card
                    key={rx.id}
                    variant="bordered"
                    className={`p-6 ${isActive ? 'bg-white' : 'bg-[#FAFDFB] opacity-75'}`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div>
                        <span className="text-[11px] uppercase tracking-wider text-[#64756E] font-bold block">
                          {ex?.category ? ex.category.replace('_', ' ') : 'Exercise'}
                        </span>
                        <h4 className="text-base font-bold text-[#172B26] mt-0.5">{exName}</h4>
                      </div>
                      <Badge variant={isActive ? 'success' : 'neutral'} size="sm">
                        {isActive ? 'Active Plan' : 'Discontinued'}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 my-3 p-3 bg-[#FAFDFB] rounded-xl text-xs border border-[#DFE8E2]">
                      <div>
                        <span className="text-[#64756E] block text-[11px]">Target Volume</span>
                        <span className="font-bold text-[#172B26]">{rx.target_sets} sets &times; {rx.target_reps} reps</span>
                      </div>
                      <div>
                        <span className="text-[#64756E] block text-[11px]">Frequency</span>
                        <span className="font-bold text-[#172B26]">{rx.frequency}</span>
                      </div>
                    </div>

                    {rx.notes && (
                      <div className="p-3 bg-[#FEF7ED] border border-[#B7791F]/25 rounded-xl text-xs mb-3">
                        <span className="font-bold text-[#B7791F] uppercase text-[10px] block">
                          Clinician Notes:
                        </span>
                        <p className="text-[#172B26] italic mt-0.5">"{rx.notes}"</p>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-3 border-t border-[#DFE8E2] text-xs text-[#64756E]">
                      <span>Workouts completed: <strong className="text-[#172B26]">{completedSessions}</strong></span>
                      <button
                        type="button"
                        onClick={() => handleTogglePrescriptionStatus(rx.id, rx.status)}
                        className={`font-bold hover:underline ${
                          isActive ? 'text-[#C44545]' : 'text-[#176B52]'
                        }`}
                      >
                        {isActive ? 'Discontinue' : 'Reactivate'}
                      </button>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PROGRESS */}
      {activeTab === 'progress' && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-3 gap-4">
            <Card variant="bordered" className="p-5 text-center">
              <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-1">Total Sessions</span>
              <p className="text-3xl font-extrabold text-[#172B26]">{progress.totalSessions}</p>
              <p className="text-xs text-[#64756E] mt-0.5">Completed sets</p>
            </Card>
            <Card variant="bordered" className="p-5 text-center">
              <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-1">Total Repetitions</span>
              <p className="text-3xl font-extrabold text-[#238A83]">{progress.totalReps}</p>
              <p className="text-xs text-[#64756E] mt-0.5">Analyzed reps</p>
            </Card>
            <Card variant="bordered" className="p-5 text-center">
              <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-1">Average Accuracy</span>
              <p className="text-3xl font-extrabold text-[#23845D]">{progress.avgAccuracy}%</p>
              <p className="text-xs text-[#64756E] mt-0.5">Biomechanical form</p>
            </Card>
          </div>

          <Card variant="bordered" className="p-6">
            <h3 className="font-bold text-sm text-[#172B26] uppercase tracking-wider mb-4">Patient Workout Activity Log</h3>
            {progress.sessionDates.length === 0 ? (
              <p className="text-xs text-[#64756E] italic">No workout history recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {progress.sessionDates.map((dateStr, idx) => (
                  <div key={idx} className="flex items-center justify-between p-3 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2] text-xs">
                    <span className="font-bold text-[#172B26]">Session #{progress.sessionDates.length - idx}</span>
                    <span className="text-[#64756E]">{new Date(dateStr).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 4: REVIEWS */}
      {activeTab === 'reviews' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-bold text-[#172B26] text-base">Archived Professional Reviews</h3>
            <Badge variant="neutral" size="sm">{reviews.length} Logged</Badge>
          </div>

          {reviews.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="w-7 h-7" />}
              title="No Reviews Logged"
              description="Open any session in the Exercise Sessions tab and click 'Review Rep' to evaluate and publish feedback."
            />
          ) : (
            reviews.map((rev) => (
              <Card key={rev.repId} variant="bordered" className="p-4.5 bg-white">
                <div className="flex items-start justify-between gap-3 pb-2 border-b border-[#DFE8E2]">
                  <div>
                    <span className="text-xs font-bold text-[#172B26]">
                      {formatExerciseName(rev.exercise)} &mdash; Rep #{rev.repIndex}
                    </span>
                    <p className="text-[11px] text-[#64756E]">{new Date(rev.createdAt).toLocaleString()}</p>
                  </div>
                  <Badge variant={rev.verdict === 'correct' ? 'success' : 'warning'} size="sm">
                    {rev.verdict === 'correct' ? '✓ Approved' : '⚠ Correction Required'}
                  </Badge>
                </div>
                <div className="mt-2.5 bg-[#FAFDFB] p-3 rounded-lg border border-[#DFE8E2]">
                  <p className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider mb-0.5">Published Feedback:</p>
                  <p className="text-xs text-[#172B26] italic">"{rev.comment || 'Verified by clinician.'}"</p>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Prescribe Exercise Modal */}
      <Modal
        isOpen={showPrescribeModal}
        onClose={() => setShowPrescribeModal(false)}
        title={`Prescribe Exercise for ${formatPatientName(patient)}`}
        subtitle="Set target repetitions, sets, frequency, and clinical cues"
        size="lg"
      >
        <form onSubmit={handleSavePrescription} className="space-y-4">
          {rxErrMsg && (
            <div className="p-3 bg-[#FDF2F2] border border-[#C44545]/20 rounded-lg text-xs text-[#C44545]">
              {rxErrMsg}
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-[#172B26] uppercase">Exercise from Catalog</label>
            <select
              value={selectedExerciseId}
              onChange={(e) => setSelectedExerciseId(e.target.value)}
              className="w-full p-2.5 border border-[#DFE8E2] rounded-lg text-sm bg-white focus:outline-none focus:border-[#176B52]"
            >
              {EXERCISE_CATALOG.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.targetBodyArea} • {ex.difficulty})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Target Repetitions"
              inputType="number"
              min={1}
              max={50}
              value={targetReps}
              onChange={(e) => setTargetReps(Math.max(1, parseInt(e.target.value) || 1))}
            />
            <Input
              label="Target Sets"
              inputType="number"
              min={1}
              max={10}
              value={targetSets}
              onChange={(e) => setTargetSets(Math.max(1, parseInt(e.target.value) || 1))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-[#172B26] uppercase">Prescribed Frequency</label>
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value)}
              className="w-full p-2.5 border border-[#DFE8E2] rounded-lg text-sm bg-white focus:outline-none focus:border-[#176B52]"
            >
              <option value="Once daily">Once daily</option>
              <option value="Twice daily">Twice daily</option>
              <option value="3x per week">3x per week</option>
              <option value="5x per week">5x per week</option>
              <option value="Every other day">Every other day</option>
              <option value="As needed for mobility">As needed for mobility</option>
            </select>
          </div>

          <Input
            label="Clinical Instructions & Patient Cues"
            value={rxNotes}
            onChange={(e) => setRxNotes(e.target.value)}
            placeholder="e.g. Keep elbows stabilized against ribs, move at 2-second tempo..."
            multiline
            rows={3}
          />

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#DFE8E2]">
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => setShowPrescribeModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={savingRx}
            >
              Save &amp; Assign Prescription
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
