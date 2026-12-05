import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import {
  backend,
  type SessionRecord,
  type PhysiotherapistDirectoryEntry,
  type PatientSessionReview,
  type ExercisePrescription,
} from '../data'
import { EXERCISE_CATALOG, getExerciseById } from '../exercise/catalog'
import { formatExerciseName } from './format'
import { getVideoUrl } from '../utils/supabaseStorage'
import {
  Dumbbell,
  User,
  TrendingUp,
  Calendar,
  Clock,
  CheckCircle,
  AlertCircle,
  Activity,
  Target,
  BarChart3,
  MessageSquare,
  Video,
  ShieldCheck,
  Sparkles,
  Check,
  FileText,
  Edit3,
  UserCheck,
  ArrowRight,
  ExternalLink,
} from 'lucide-react'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import Badge from '../components/ui/Badge'
import EmptyState from '../components/ui/EmptyState'
import Modal from '../components/ui/Modal'

export default function PatientDashboard() {
  const { profile, refresh } = useAuth()
  const [sessions, setSessions] = useState<SessionRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [reviews, setReviews] = useState<PatientSessionReview[]>([])
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [reviewVideos, setReviewVideos] = useState<Record<string, string>>({})
  const [loadingVideos, setLoadingVideos] = useState<Record<string, boolean>>({})
  const [activeTab, setActiveTab] = useState<'overview' | 'exercises' | 'reviews' | 'physiotherapist' | 'progress' | 'profile'>('overview')
  const [error, setError] = useState('')
  const [physiotherapist, setPhysiotherapist] = useState<PhysiotherapistDirectoryEntry | null>(null)
  const [physioLoading, setPhysioLoading] = useState(true)
  const [physioError, setPhysioError] = useState('')
  const [prescriptions, setPrescriptions] = useState<ExercisePrescription[]>([])
  const [prescriptionsLoading, setPrescriptionsLoading] = useState(true)

  // Edit profile state
  const [showEditProfileModal, setShowEditProfileModal] = useState(false)
  const [editName, setEditName] = useState('')
  const [editAge, setEditAge] = useState<number | ''>('')
  const [editLocation, setEditLocation] = useState('')
  const [editType, setEditType] = useState('')
  const [editDuration, setEditDuration] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editLimitations, setEditLimitations] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileSuccess, setProfileSuccess] = useState('')
  const [profileError, setProfileError] = useState('')

  const openEditProfile = () => {
    setEditName(profile?.full_name || '')
    setEditAge(profile?.patient_details?.age ?? '')
    setEditLocation(profile?.patient_details?.injuryLocation || '')
    setEditType(profile?.patient_details?.injuryType || '')
    setEditDuration(profile?.patient_details?.duration || '')
    setEditDesc(profile?.patient_details?.description || '')
    setEditLimitations(profile?.patient_details?.movementLimitations || '')
    setProfileSuccess('')
    setProfileError('')
    setShowEditProfileModal(true)
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editName.trim()) {
      setProfileError('Please enter your full name.')
      return
    }
    setSavingProfile(true)
    setProfileError('')
    setProfileSuccess('')
    try {
      await backend.updatePatientProfile({
        full_name: editName.trim(),
        age: editAge === '' ? null : Number(editAge),
        injuryLocation: editLocation.trim(),
        injuryType: editType.trim(),
        duration: editDuration.trim(),
        description: editDesc.trim(),
        movementLimitations: editLimitations.trim(),
      })
      await refresh()
      setProfileSuccess('Profile updated successfully.')
      setShowEditProfileModal(false)
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Could not update profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setReviewsLoading(true)
    setPhysioLoading(true)
    setPrescriptionsLoading(true)

    const [rxRes, sessRes, physioRes, revRes] = await Promise.allSettled([
      backend.listPrescriptions(),
      backend.listMySessions(),
      backend.getMyPhysiotherapist(),
      backend.listMyReviews(),
    ])

    if (rxRes.status === 'fulfilled') setPrescriptions(rxRes.value)
    setPrescriptionsLoading(false)

    if (sessRes.status === 'fulfilled') setSessions(sessRes.value)
    else setError(sessRes.reason instanceof Error ? sessRes.reason.message : 'Could not load sessions.')
    setLoading(false)

    if (physioRes.status === 'fulfilled') setPhysiotherapist(physioRes.value)
    else setPhysioError(physioRes.reason instanceof Error ? physioRes.reason.message : 'Could not load physiotherapist.')
    setPhysioLoading(false)

    if (revRes.status === 'fulfilled') setReviews(revRes.value)
    setReviewsLoading(false)
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const loadSessionVideo = async (sessionId: string, storagePath: string) => {
    if (reviewVideos[sessionId] || loadingVideos[sessionId]) return
    setLoadingVideos((prev) => ({ ...prev, [sessionId]: true }))
    try {
      const url = await getVideoUrl(storagePath)
      if (url) {
        setReviewVideos((prev) => ({ ...prev, [sessionId]: url }))
      }
    } catch (err) {
      console.error('Failed to load session video:', err)
    } finally {
      setLoadingVideos((prev) => ({ ...prev, [sessionId]: false }))
    }
  }

  const totalReps = sessions.reduce((sum, s) => sum + s.total_reps, 0)
  const correctReps = sessions.reduce((sum, s) => sum + s.correct_reps, 0)
  const accuracy = totalReps > 0 ? Math.round((correctReps / totalReps) * 100) : 0
  const todaySessions = sessions.filter((s) => {
    const today = new Date().toDateString()
    return new Date(s.started_at).toDateString() === today
  }).length

  const reviewedCount = reviews.filter((r) => r.status === 'reviewed').length
  const pendingCount = reviews.filter((r) => r.status === 'pending').length

  // Quick primary exercise action: first prescription if available, else bicep curl
  const primaryExerciseId = prescriptions.length > 0 ? prescriptions[0].exercise_id : 'bicep_curl'

  return (
    <div className="min-h-screen bg-[#F7F9F8]">
      {/* Welcome Banner */}
      <div className="bg-white border-b border-[#DFE8E2]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge variant="mint" size="sm">Patient Portal</Badge>
                {physiotherapist && (
                  <span className="text-xs text-[#64756E] flex items-center gap-1">
                    • Supervised by Dr. {physiotherapist.full_name}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#172B26]">
                Welcome back, {profile?.full_name ? profile.full_name.split(' ')[0] : 'Patient'}
              </h1>
              <p className="text-sm text-[#64756E] mt-0.5">
                Track your prescribed exercises, form accuracy, and physician reviews.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={openEditProfile}
                leftIcon={<Edit3 className="w-3.5 h-3.5 text-[#176B52]" />}
              >
                Edit Medical Profile
              </Button>
              <Link to={`/exercise/${primaryExerciseId}/instructions`}>
                <Button
                  variant="primary"
                  size="sm"
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Start Exercise
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white border-b border-[#DFE8E2] sticky top-16 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex space-x-6 sm:space-x-8 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setActiveTab('overview')}
              className={`py-3.5 px-1 border-b-2 font-semibold text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === 'overview'
                  ? 'border-[#176B52] text-[#176B52]'
                  : 'border-transparent text-[#64756E] hover:text-[#172B26]'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Overview</span>
            </button>
            <button
              onClick={() => setActiveTab('exercises')}
              className={`py-3.5 px-1 border-b-2 font-semibold text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === 'exercises'
                  ? 'border-[#176B52] text-[#176B52]'
                  : 'border-transparent text-[#64756E] hover:text-[#172B26]'
              }`}
            >
              <Dumbbell className="w-4 h-4" />
              <span>Exercise Catalog</span>
              {prescriptions.length > 0 && (
                <span className="px-1.5 py-0.2 bg-[#F2F8F5] text-[#176B52] text-xs font-bold rounded-full border border-[#C3DFD5]">
                  {prescriptions.length} prescribed
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('reviews')}
              className={`py-3.5 px-1 border-b-2 font-semibold text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === 'reviews'
                  ? 'border-[#176B52] text-[#176B52]'
                  : 'border-transparent text-[#64756E] hover:text-[#172B26]'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Physician Reviews</span>
              {reviewedCount > 0 && (
                <Badge variant="success" size="sm">{reviewedCount}</Badge>
              )}
              {pendingCount > 0 && (
                <Badge variant="warning" size="sm">{pendingCount} pending</Badge>
              )}
            </button>
            <button
              onClick={() => setActiveTab('physiotherapist')}
              className={`py-3.5 px-1 border-b-2 font-semibold text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === 'physiotherapist'
                  ? 'border-[#176B52] text-[#176B52]'
                  : 'border-transparent text-[#64756E] hover:text-[#172B26]'
              }`}
            >
              <User className="w-4 h-4" />
              <span>My Clinician</span>
            </button>
            <button
              onClick={() => setActiveTab('progress')}
              className={`py-3.5 px-1 border-b-2 font-semibold text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === 'progress'
                  ? 'border-[#176B52] text-[#176B52]'
                  : 'border-transparent text-[#64756E] hover:text-[#172B26]'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>Progress Analytics</span>
            </button>
            <button
              onClick={() => setActiveTab('profile')}
              className={`py-3.5 px-1 border-b-2 font-semibold text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === 'profile'
                  ? 'border-[#176B52] text-[#176B52]'
                  : 'border-transparent text-[#64756E] hover:text-[#172B26]'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Profile & Care Info</span>
            </button>
          </nav>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            {/* Real Stats Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card variant="bordered" className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2.5 bg-[#F2F8F5] rounded-xl text-[#176B52] border border-[#C3DFD5]">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-[#64756E] uppercase tracking-wider">Completed</span>
                </div>
                <p className="text-3xl font-extrabold text-[#172B26]">{sessions.length}</p>
                <p className="text-xs text-[#64756E] mt-0.5">Total Exercise Sessions</p>
              </Card>

              <Card variant="bordered" className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2.5 bg-[#F0F9F8] rounded-xl text-[#238A83] border border-[#ABDED8]">
                    <Dumbbell className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-[#64756E] uppercase tracking-wider">Volume</span>
                </div>
                <p className="text-3xl font-extrabold text-[#172B26]">{totalReps}</p>
                <p className="text-xs text-[#64756E] mt-0.5">Total Repetitions Tracked</p>
              </Card>

              <Card variant="bordered" className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2.5 bg-[#EAF5EE] rounded-xl text-[#23845D] border border-[#23845D]/20">
                    <CheckCircle className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-[#64756E] uppercase tracking-wider">Form Score</span>
                </div>
                <p className="text-3xl font-extrabold text-[#23845D]">{accuracy}%</p>
                <p className="text-xs text-[#64756E] mt-0.5">AI Biomechanical Accuracy</p>
              </Card>

              <Card variant="bordered" className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2.5 bg-[#FEF7ED] rounded-xl text-[#B7791F] border border-[#B7791F]/20">
                    <Clock className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-[#64756E] uppercase tracking-wider">Today</span>
                </div>
                <p className="text-3xl font-extrabold text-[#172B26]">{todaySessions}</p>
                <p className="text-xs text-[#64756E] mt-0.5">Sessions Logged Today</p>
              </Card>
            </div>

            {/* Prescribed Plan or Quick Start Highlight */}
            {prescriptions.length > 0 ? (
              <div className="bg-white rounded-2xl p-6 border border-[#DFE8E2] shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F2F8F5] border border-[#C3DFD5] text-[#176B52] flex items-center justify-center shrink-0">
                      <Target className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-[#172B26]">Today's Prescribed Plan</h2>
                      <p className="text-xs text-[#64756E]">Assigned by your supervising physiotherapist</p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setActiveTab('exercises')}>
                    View All Prescriptions →
                  </Button>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  {prescriptions.slice(0, 2).map((rx) => {
                    const ex = getExerciseById(rx.exercise_id)
                    return (
                      <div key={rx.id} className="p-4 rounded-xl bg-[#F2F8F5] border border-[#DFE8E2] flex items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-bold text-sm text-[#172B26]">{ex?.name || formatExerciseName(rx.exercise_id)}</span>
                            <Badge variant="mint" size="sm">{rx.frequency}</Badge>
                          </div>
                          <p className="text-xs text-[#176B52] font-semibold">
                            Target: {rx.target_sets} sets × {rx.target_reps} reps
                          </p>
                          {rx.notes && (
                            <p className="text-xs text-[#64756E] italic mt-1 line-clamp-1">"{rx.notes}"</p>
                          )}
                        </div>
                        <Link
                          to={`/exercise/${rx.exercise_id}/instructions`}
                          state={{ repCount: rx.target_reps, targetSets: rx.target_sets, notes: rx.notes }}
                        >
                          <Button variant="primary" size="sm">
                            Start
                          </Button>
                        </Link>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                <Card variant="bordered" className="p-6 bg-gradient-to-br from-[#F2F8F5] to-white">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="p-2.5 bg-white rounded-xl text-[#176B52] border border-[#DFE8E2] shadow-xs">
                      <Target className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-[#172B26]">Recommended Exercise</h3>
                      <p className="text-xs text-[#64756E]">Bicep Curl & Arm Rehabilitation</p>
                    </div>
                  </div>
                  <p className="text-xs text-[#64756E] mb-4 leading-relaxed">
                    Test your elbow flexion and extension with real-time pose tracking and voice guidance.
                  </p>
                  <Link to="/exercise/bicep-curl/instructions">
                    <Button variant="primary" size="md" fullWidth>
                      Start Recommended Exercise
                    </Button>
                  </Link>
                </Card>

                <Card variant="bordered" className="p-6">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="p-2.5 bg-[#F7F9F8] rounded-xl text-[#238A83] border border-[#DFE8E2]">
                      <BarChart3 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-[#172B26]">Detailed Analytics</h3>
                      <p className="text-xs text-[#64756E]">Joint angles & accuracy history</p>
                    </div>
                  </div>
                  <p className="text-xs text-[#64756E] mb-4 leading-relaxed">
                    View rep consistency, flagged reps, and progress trends over the past 30 days.
                  </p>
                  <Link to="/progress">
                    <Button variant="outline" size="md" fullWidth>
                      Open Progress Dashboard
                    </Button>
                  </Link>
                </Card>
              </div>
            )}

            {/* Recent Sessions List */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#172B26]">Recent Exercise Sessions</h2>
                  <p className="text-xs text-[#64756E]">Biomechanical logs and review records</p>
                </div>
                {sessions.length > 5 && (
                  <Button variant="ghost" size="sm" onClick={() => setActiveTab('progress')}>
                    View All ({sessions.length})
                  </Button>
                )}
              </div>

              {loading && (
                <div className="p-8 text-center text-sm text-[#64756E]">
                  Loading exercise records...
                </div>
              )}

              {error && (
                <div className="p-4 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl text-sm text-[#C44545]">
                  {error}
                </div>
              )}

              {!loading && !error && sessions.length === 0 && (
                <EmptyState
                  icon={<Dumbbell className="w-7 h-7" />}
                  title="No Exercise Sessions Recorded"
                  description="Begin your first supervised rehabilitation session. The camera will guide your movements and record rep accuracy in real time."
                  action={
                    <Link to="/exercise/bicep-curl/instructions">
                      <Button variant="primary" size="md">
                        Start First Session
                      </Button>
                    </Link>
                  }
                />
              )}

              {!loading && !error && sessions.length > 0 && (
                <Card variant="bordered" className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#FAFDFB] border-b border-[#DFE8E2]">
                        <tr>
                          <th className="px-5 py-3 text-xs font-bold text-[#64756E] uppercase tracking-wider">Date & Time</th>
                          <th className="px-5 py-3 text-xs font-bold text-[#64756E] uppercase tracking-wider">Exercise</th>
                          <th className="px-5 py-3 text-xs font-bold text-[#64756E] uppercase tracking-wider">Reps</th>
                          <th className="px-5 py-3 text-xs font-bold text-[#64756E] uppercase tracking-wider">Accuracy</th>
                          <th className="px-5 py-3 text-xs font-bold text-[#64756E] uppercase tracking-wider">Physio Status</th>
                          <th className="px-5 py-3 text-xs font-bold text-[#64756E] uppercase tracking-wider text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DFE8E2]">
                        {sessions.slice(0, 5).map((s) => {
                          const sessAcc = s.total_reps > 0 ? Math.round((s.correct_reps / s.total_reps) * 100) : 0
                          return (
                            <tr key={s.id} className="hover:bg-[#F2F8F5]/40 transition-colors">
                              <td className="px-5 py-3.5 whitespace-nowrap text-[#172B26] font-medium text-xs">
                                {new Date(s.started_at).toLocaleDateString()} &middot; {new Date(s.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </td>
                              <td className="px-5 py-3.5 whitespace-nowrap text-[#172B26] font-semibold">
                                {formatExerciseName(s.exercise, s.side)}
                              </td>
                              <td className="px-5 py-3.5 whitespace-nowrap text-[#172B26] text-xs">
                                <span className="font-bold text-[#23845D]">{s.correct_reps}</span> / {s.total_reps} reps
                              </td>
                              <td className="px-5 py-3.5 whitespace-nowrap">
                                <Badge variant={sessAcc >= 80 ? 'success' : sessAcc >= 60 ? 'warning' : 'error'} size="sm">
                                  {sessAcc}% form score
                                </Badge>
                              </td>
                              <td className="px-5 py-3.5 whitespace-nowrap">
                                {s.flagged_reps > 0 ? (
                                  <Badge variant="warning" size="sm" icon={<AlertCircle className="w-3 h-3" />}>
                                    {s.flagged_reps} flagged
                                  </Badge>
                                ) : (
                                  <Badge variant="success" size="sm" icon={<Check className="w-3 h-3" />}>
                                    Form clean
                                  </Badge>
                                )}
                              </td>
                              <td className="px-5 py-3.5 whitespace-nowrap text-right">
                                <Link
                                  to={`/sessions/${s.id}`}
                                  className="text-xs font-bold text-[#176B52] hover:text-[#125541] inline-flex items-center gap-1"
                                >
                                  <span>Inspect</span>
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: EXERCISE CATALOG & PRESCRIPTIONS */}
        {activeTab === 'exercises' && (
          <div className="space-y-10">
            {/* Prescribed Exercises Section */}
            <div>
              <div className="mb-4">
                <div className="flex items-center gap-2 mb-1">
                  <FileText className="w-5 h-5 text-[#176B52]" />
                  <h2 className="text-xl font-bold text-[#172B26]">Prescribed by Your Physiotherapist</h2>
                </div>
                <p className="text-sm text-[#64756E]">
                  Targeted rehabilitation exercises customized specifically for your recovery plan by {physiotherapist?.full_name || 'your physiotherapist'}.
                </p>
              </div>

              {prescriptionsLoading && (
                <p className="text-sm text-[#64756E]">Loading your prescribed exercises...</p>
              )}

              {!prescriptionsLoading && prescriptions.length === 0 && (
                <EmptyState
                  icon={<FileText className="w-7 h-7" />}
                  title="No Active Prescriptions"
                  description="Your supervising physiotherapist has not assigned a personalized exercise prescription yet. You can still practice any exercise from the catalog below."
                />
              )}

              {!prescriptionsLoading && prescriptions.length > 0 && (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {prescriptions.map((rx) => {
                    const ex = getExerciseById(rx.exercise_id)
                    const exName = ex?.name || formatExerciseName(rx.exercise_id)
                    const completedCount = sessions.filter((s) => s.exercise === rx.exercise_id).length

                    return (
                      <Card
                        key={rx.id}
                        variant="bordered"
                        className="p-6 border-l-4 border-l-[#176B52] hover:shadow-md transition-shadow flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-start justify-between mb-3">
                            <Badge variant="mint" size="sm">Prescribed Regimen</Badge>
                            <span className="text-xs font-semibold text-[#64756E]">{rx.frequency}</span>
                          </div>
                          <h3 className="text-lg font-bold text-[#172B26] mb-1">{exName}</h3>
                          <p className="text-xs text-[#176B52] font-semibold mb-3">
                            Prescribed: {rx.target_sets} sets &times; {rx.target_reps} repetitions
                          </p>
                          {rx.notes && (
                            <div className="bg-[#FEF7ED] border border-[#B7791F]/25 rounded-xl p-3 mb-4">
                              <p className="text-[11px] font-bold text-[#B7791F] uppercase tracking-wider mb-0.5">Clinician Instructions:</p>
                              <p className="text-xs text-[#172B26] italic">"{rx.notes}"</p>
                            </div>
                          )}
                          <p className="text-xs text-[#64756E] mb-4">
                            Completed sessions: <strong className="text-[#172B26]">{completedCount}</strong>
                          </p>
                        </div>
                        <Link
                          to={`/exercise/${rx.exercise_id}/instructions`}
                          state={{ repCount: rx.target_reps, targetSets: rx.target_sets, notes: rx.notes }}
                        >
                          <Button variant="primary" size="md" fullWidth rightIcon={<ArrowRight className="w-4 h-4" />}>
                            Start Prescribed Session
                          </Button>
                        </Link>
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Exercise Catalog Section */}
            <div>
              <div className="mb-4">
                <div className="flex items-center gap-2 mb-1">
                  <Dumbbell className="w-5 h-5 text-[#238A83]" />
                  <h2 className="text-xl font-bold text-[#172B26]">Full Rehabilitation Catalog</h2>
                </div>
                <p className="text-sm text-[#64756E]">
                  Real-time biomechanical MediaPipe tracking with joint-angle validation and form correction.
                </p>
              </div>

              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {EXERCISE_CATALOG.map((ex) => (
                  <Card
                    key={ex.id}
                    variant="bordered"
                    className="p-6 hover:shadow-md transition-shadow flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-[#F2F8F5] border border-[#C3DFD5] text-[#176B52] flex items-center justify-center">
                          <Dumbbell className="w-4 h-4" />
                        </div>
                        <Badge variant="mint" size="sm">{ex.difficulty}</Badge>
                      </div>
                      <h3 className="text-base font-bold text-[#172B26] mb-1">{ex.name}</h3>
                      <p className="text-xs text-[#64756E] mb-2.5">
                        {ex.targetBodyArea} &middot; {ex.estimatedDurationMinutes} mins
                      </p>
                      <p className="text-xs text-[#64756E] mb-4 line-clamp-2 leading-relaxed">
                        {ex.description}
                      </p>
                      <div className="mb-4 flex flex-wrap gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-[#FAFDFB] border border-[#DFE8E2] text-[#172B26] font-mono">
                          {ex.cameraPlacement.recommendedView.toUpperCase()} VIEW
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#FAFDFB] border border-[#DFE8E2] text-[#64756E]">
                          {ex.primaryAngleLabel}
                        </span>
                      </div>
                    </div>
                    <Link to={`/exercise/${ex.id}/instructions`}>
                      <Button variant="outline" size="sm" fullWidth>
                        View Setup & Checklist
                      </Button>
                    </Link>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PHYSICIAN REVIEWS */}
        {activeTab === 'reviews' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#172B26]">Physiotherapist Feedback & Reviews</h2>
                <p className="text-sm text-[#64756E]">
                  Reviews and clinical evaluations from supervising doctor: {physiotherapist?.full_name || 'Assigned Physiotherapist'}
                </p>
              </div>
              <div className="flex gap-2">
                <Badge variant="success" size="md">{reviewedCount} Reviewed</Badge>
                <Badge variant="warning" size="md">{pendingCount} Pending Review</Badge>
              </div>
            </div>

            {reviewsLoading && <p className="text-sm text-[#64756E]">Loading exercise reviews...</p>}

            {!reviewsLoading && reviews.length === 0 && (
              <EmptyState
                icon={<MessageSquare className="w-7 h-7" />}
                title="No Reviews Yet"
                description="When you complete exercise sessions, reps needing manual attention are flagged and routed to your physiotherapist. Clinical feedback will appear here."
                action={
                  <Link to="/exercise/bicep-curl/instructions">
                    <Button variant="primary" size="md">
                      Start an Exercise Session
                    </Button>
                  </Link>
                }
              />
            )}

            {!reviewsLoading && reviews.length > 0 && (
              <div className="space-y-6">
                {reviews.map(({ session, status, reviews: repReviews }) => (
                  <Card key={session.id} variant="bordered" className="p-6">
                    {/* Header */}
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#DFE8E2]">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-bold text-[#172B26]">
                            {formatExerciseName(session.exercise, session.side)}
                          </h3>
                          {status === 'reviewed' ? (
                            <Badge variant="success" size="sm" icon={<CheckCircle className="w-3 h-3" />}>
                              Reviewed by Physiotherapist
                            </Badge>
                          ) : status === 'pending' ? (
                            <Badge variant="warning" size="sm" icon={<Clock className="w-3 h-3" />}>
                              Pending Review
                            </Badge>
                          ) : (
                            <Badge variant="neutral" size="sm">
                              Routine (No Flagged Issues)
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-[#64756E] mt-1 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          Session recorded {new Date(session.started_at).toLocaleDateString()} at {new Date(session.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>

                      <Link to={`/sessions/${session.id}`} className="text-xs font-bold text-[#176B52] hover:text-[#125541]">
                        View Full Session Details &rarr;
                      </Link>
                    </div>

                    {/* AI Assessment vs Clinical Review */}
                    <div className="grid md:grid-cols-2 gap-6 my-5">
                      {/* Left: AI Assessment */}
                      <div className="bg-[#FAFDFB] rounded-xl p-4 border border-[#DFE8E2]">
                        <div className="flex items-center gap-2 mb-3">
                          <Sparkles className="w-4 h-4 text-[#176B52]" />
                          <h4 className="font-bold text-xs text-[#172B26] uppercase tracking-wider">
                            AI Landmark Tracking
                          </h4>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center mb-3">
                          <div className="bg-white p-2.5 rounded-lg border border-[#DFE8E2]">
                            <p className="text-base font-bold text-[#172B26]">{session.total_reps}</p>
                            <p className="text-[10px] text-[#64756E]">Total Reps</p>
                          </div>
                          <div className="bg-white p-2.5 rounded-lg border border-[#DFE8E2]">
                            <p className="text-base font-bold text-[#23845D]">{session.correct_reps}</p>
                            <p className="text-[10px] text-[#64756E]">AI Correct</p>
                          </div>
                          <div className="bg-white p-2.5 rounded-lg border border-[#DFE8E2]">
                            <p className="text-base font-bold text-[#B7791F]">{session.flagged_reps}</p>
                            <p className="text-[10px] text-[#64756E]">Flagged Reps</p>
                          </div>
                        </div>

                        {session.avg_confidence !== null && (
                          <p className="text-xs text-[#64756E] mb-2">
                            AI Confidence: <strong className="text-[#172B26]">{Math.round(session.avg_confidence * 100)}%</strong>
                          </p>
                        )}

                        {session.tips && session.tips.length > 0 && (
                          <div className="mt-2">
                            <p className="text-xs font-semibold text-[#172B26] mb-1">AI Form Observations:</p>
                            <ul className="text-xs text-[#64756E] space-y-1 list-disc list-inside">
                              {session.tips.map((tip, idx) => (
                                <li key={idx}>{tip}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* Right: Physiotherapist Review */}
                      <div className="bg-[#F2F8F5] rounded-xl p-4 border border-[#C3DFD5]">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-[#176B52]" />
                            <h4 className="font-bold text-xs text-[#176B52] uppercase tracking-wider">
                              Clinician Assessment
                            </h4>
                          </div>
                          {physiotherapist && (
                            <span className="text-xs font-semibold text-[#176B52]">
                              Dr. {physiotherapist.full_name}
                            </span>
                          )}
                        </div>

                        {status === 'reviewed' && repReviews.length > 0 ? (
                          <div className="space-y-3">
                            {repReviews.map((rev) => (
                              <div key={rev.repId} className="bg-white p-3 rounded-lg border border-[#DFE8E2] space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-semibold text-[#172B26]">
                                    Rep #{rev.repIndex} Clinical Verdict:
                                  </span>
                                  <Badge variant={rev.verdict === 'correct' ? 'success' : 'error'} size="sm">
                                    {rev.verdict === 'correct' ? '✓ Correct Form' : '⚠ Needs Correction'}
                                  </Badge>
                                </div>
                                {rev.comment ? (
                                  <div>
                                    <p className="text-[11px] font-semibold text-[#64756E]">Physiotherapist Feedback:</p>
                                    <p className="text-xs text-[#172B26] italic bg-[#FAFDFB] p-2 rounded border border-[#DFE8E2]">
                                      "{rev.comment}"
                                    </p>
                                  </div>
                                ) : (
                                  <p className="text-xs text-[#64756E] italic">No written note provided.</p>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : status === 'pending' ? (
                          <div className="py-6 text-center text-[#64756E]">
                            <Clock className="w-7 h-7 text-[#B7791F] mx-auto mb-2" />
                            <p className="text-sm font-bold text-[#172B26]">Awaiting Clinician Review</p>
                            <p className="text-xs text-[#64756E] mt-1 max-w-xs mx-auto">
                              Your supervising physiotherapist will inspect the flagged repetitions and provide corrective guidance.
                            </p>
                          </div>
                        ) : (
                          <div className="py-6 text-center text-[#64756E]">
                            <CheckCircle className="w-7 h-7 text-[#23845D] mx-auto mb-2" />
                            <p className="text-sm font-bold text-[#172B26]">No Form Issues Flagged</p>
                            <p className="text-xs text-[#64756E] mt-1 max-w-xs mx-auto">
                              Every repetition was completed within the validated anatomical movement thresholds.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Session Video Playback */}
                    {session.video_storage_path && (
                      <div className="mt-4 pt-4 border-t border-[#DFE8E2]">
                        <div className="flex items-center gap-2 mb-2">
                          <Video className="w-4 h-4 text-[#176B52]" />
                          <h4 className="text-xs font-bold text-[#172B26] uppercase tracking-wider">Session Video Recording</h4>
                          <Badge variant="mint" size="sm">Encrypted Video Available</Badge>
                        </div>
                        {reviewVideos[session.id] ? (
                          <div className="max-w-xl">
                            <video
                              controls
                              className="w-full rounded-xl bg-black shadow-sm max-h-[340px]"
                              src={reviewVideos[session.id]}
                            >
                              Your browser does not support video playback.
                            </video>
                          </div>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            loading={loadingVideos[session.id]}
                            onClick={() => loadSessionVideo(session.id, session.video_storage_path!)}
                            leftIcon={<Video className="w-4 h-4 text-[#238A83]" />}
                          >
                            Load Session Recording
                          </Button>
                        )}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: PHYSIOTHERAPIST */}
        {activeTab === 'physiotherapist' && (
          <div className="max-w-3xl">
            <h2 className="text-xl font-bold text-[#172B26] mb-5">Your Assigned Physiotherapist</h2>
            {physioLoading && <p className="text-sm text-[#64756E]">Loading clinician details...</p>}
            {physioError && <p className="text-sm text-[#C44545] mb-4">{physioError}</p>}
            {!physioLoading && !physiotherapist && !physioError && (
              <EmptyState
                icon={<User className="w-7 h-7" />}
                title="No Physiotherapist Assigned"
                description="You are currently not paired with a licensed physiotherapist. Contact support or update your profile to choose a clinician."
              />
            )}
            {physiotherapist && (
              <Card variant="bordered" className="p-7">
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-[#F2F8F5] border border-[#C3DFD5] flex items-center justify-center text-[#176B52] font-bold text-xl shrink-0">
                    Dr
                  </div>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <h3 className="text-xl font-bold text-[#172B26]">Dr. {physiotherapist.full_name}</h3>
                      <Badge variant="success" size="sm">Active Care Provider</Badge>
                    </div>

                    <p className="text-sm font-semibold text-[#176B52]">{physiotherapist.qualification}</p>
                    <p className="text-xs text-[#64756E] mt-0.5">{physiotherapist.specialization}</p>

                    <div className="grid sm:grid-cols-2 gap-3 my-4 p-4 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2] text-xs">
                      <div>
                        <span className="text-[#64756E] block mb-0.5">Clinical Experience</span>
                        <span className="font-bold text-[#172B26]">{physiotherapist.experience_years} years in physical therapy</span>
                      </div>
                      <div>
                        <span className="text-[#64756E] block mb-0.5">Licensing / Registration</span>
                        <span className="font-bold text-[#172B26]">{physiotherapist.professional_registration || 'Verified Practitioner'}</span>
                      </div>
                      {physiotherapist.email && (
                        <div className="sm:col-span-2">
                          <span className="text-[#64756E] block mb-0.5">Clinical Contact</span>
                          <span className="font-medium text-[#172B26]">{physiotherapist.email}</span>
                        </div>
                      )}
                    </div>

                    {physiotherapist.biography && (
                      <div className="mt-3">
                        <h4 className="text-xs font-bold text-[#64756E] uppercase tracking-wider mb-1">Biography</h4>
                        <p className="text-xs text-[#172B26] leading-relaxed bg-[#F7F9F8] p-3 rounded-lg border border-[#DFE8E2]">
                          {physiotherapist.biography}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            )}
          </div>
        )}

        {/* TAB 5: PROGRESS */}
        {activeTab === 'progress' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-[#172B26]">Recovery Analytics & Trends</h2>
                <p className="text-xs text-[#64756E]">Longitudinal performance based on recorded sessions</p>
              </div>
              <Link to="/progress">
                <Button variant="outline" size="sm">
                  Open Advanced Charts →
                </Button>
              </Link>
            </div>

            {loading && <p className="text-sm text-[#64756E]">Loading analytics...</p>}

            {!loading && !error && sessions.length === 0 ? (
              <EmptyState
                icon={<TrendingUp className="w-7 h-7" />}
                title="No Progress Recorded"
                description="Complete your prescribed repetitions to populate the tracking metrics."
                action={
                  <Link to="/exercise/bicep-curl/instructions">
                    <Button variant="primary" size="md">Start Exercise</Button>
                  </Link>
                }
              />
            ) : !loading && !error && sessions.length > 0 ? (
              <>
                <div className="grid md:grid-cols-3 gap-4">
                  <Card variant="bordered" className="p-6 text-center">
                    <p className="text-3xl font-extrabold text-[#176B52] mb-1">{sessions.length}</p>
                    <p className="text-xs font-semibold text-[#64756E]">Total Sessions Completed</p>
                  </Card>
                  <Card variant="bordered" className="p-6 text-center">
                    <p className="text-3xl font-extrabold text-[#238A83] mb-1">{totalReps}</p>
                    <p className="text-xs font-semibold text-[#64756E]">Total Verified Repetitions</p>
                  </Card>
                  <Card variant="bordered" className="p-6 text-center">
                    <p className="text-3xl font-extrabold text-[#23845D] mb-1">{accuracy}%</p>
                    <p className="text-xs font-semibold text-[#64756E]">Average Form Accuracy</p>
                  </Card>
                </div>

                <Card variant="bordered" className="p-6">
                  <h3 className="text-sm font-bold text-[#172B26] uppercase tracking-wider mb-4">
                    Session Log History
                  </h3>
                  <div className="space-y-2.5">
                    {sessions.slice(0, 10).map((s) => (
                      <div key={s.id} className="flex items-center justify-between p-3.5 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2]">
                        <div>
                          <p className="font-bold text-sm text-[#172B26]">{formatExerciseName(s.exercise, s.side)}</p>
                          <p className="text-xs text-[#64756E]">{new Date(s.started_at).toLocaleDateString()} at {new Date(s.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-bold text-[#172B26]">{s.correct_reps} / {s.total_reps} correct reps</p>
                          <Badge variant={s.total_reps > 0 && (s.correct_reps / s.total_reps) >= 0.8 ? 'success' : 'warning'} size="sm">
                            {s.total_reps > 0 ? Math.round((s.correct_reps / s.total_reps) * 100) : 0}% accuracy
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </>
            ) : null}
          </div>
        )}

        {/* TAB 6: PROFILE & CARE INFO */}
        {activeTab === 'profile' && (
          <div className="max-w-3xl space-y-6">
            {profileSuccess && (
              <div className="p-4 bg-[#EAF5EE] border border-[#23845D]/25 text-[#23845D] rounded-xl text-xs sm:text-sm font-medium flex items-center justify-between">
                <span>{profileSuccess}</span>
                <button type="button" onClick={() => setProfileSuccess('')} className="font-bold">&times;</button>
              </div>
            )}

            <Card variant="bordered" className="p-7">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#DFE8E2] mb-6">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-[#F2F8F5] border border-[#C3DFD5] flex items-center justify-center text-[#176B52] font-bold text-xl">
                    {profile?.full_name ? profile.full_name.charAt(0).toUpperCase() : 'P'}
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-[#172B26]">{profile?.full_name || 'Patient'}</h2>
                    <p className="text-xs text-[#64756E]">{profile?.email || 'No email registered'}</p>
                    <Badge variant="mint" size="sm" className="mt-1">
                      Registered Rehabilitation Patient
                    </Badge>
                  </div>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={openEditProfile}
                  leftIcon={<Edit3 className="w-4 h-4" />}
                >
                  Edit Profile Details
                </Button>
              </div>

              <div className="space-y-6">
                <div>
                  <h3 className="text-xs font-bold text-[#64756E] uppercase tracking-wider mb-3">
                    Condition & Clinical Profile
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="p-3.5 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2]">
                      <span className="text-xs text-[#64756E] block mb-0.5">Patient Age</span>
                      <span className="font-bold text-[#172B26] text-sm">
                        {profile?.patient_details?.age ? `${profile.patient_details.age} years old` : 'Not specified'}
                      </span>
                    </div>
                    <div className="p-3.5 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2]">
                      <span className="text-xs text-[#64756E] block mb-0.5">Injury Location</span>
                      <span className="font-bold text-[#172B26] text-sm capitalize">
                        {profile?.patient_details?.injuryLocation || 'Not specified'}
                      </span>
                    </div>
                    <div className="p-3.5 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2]">
                      <span className="text-xs text-[#64756E] block mb-0.5">Injury Type</span>
                      <span className="font-bold text-[#172B26] text-sm capitalize">
                        {profile?.patient_details?.injuryType || 'General Physiotherapy'}
                      </span>
                    </div>
                    <div className="p-3.5 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2]">
                      <span className="text-xs text-[#64756E] block mb-0.5">Condition Duration</span>
                      <span className="font-bold text-[#172B26] text-sm">
                        {profile?.patient_details?.duration?.replace(/_/g, ' ') || 'Not specified'}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <span className="text-xs font-bold text-[#64756E] uppercase tracking-wider block mb-2">
                    Movement Limitations
                  </span>
                  <div className="p-3.5 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2] text-xs text-[#172B26]">
                    {profile?.patient_details?.movementLimitations
                      ? profile.patient_details.movementLimitations
                      : 'None reported. You can specify any movement restrictions, pain triggers, or mobility limitations by editing your profile.'}
                  </div>
                </div>

                <div>
                  <span className="text-xs font-bold text-[#64756E] uppercase tracking-wider block mb-2">
                    Medical Notes & Symptoms
                  </span>
                  <div className="p-3.5 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2] text-xs text-[#172B26] leading-relaxed">
                    {profile?.patient_details?.description
                      ? profile.patient_details.description
                      : 'No detailed clinical notes entered.'}
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Edit Patient Profile Modal */}
        <Modal
          isOpen={showEditProfileModal}
          onClose={() => setShowEditProfileModal(false)}
          title="Edit Patient Profile"
          subtitle="Update your contact name, condition details, and mobility limitations"
          size="lg"
        >
          {profileError && (
            <div className="mb-4 p-3 bg-[#FDF2F2] border border-[#C44545]/25 text-[#C44545] rounded-xl text-xs font-medium">
              {profileError}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Input
                  label="Full Name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="e.g. John Doe"
                  required
                />
              </div>
              <div>
                <Input
                  label="Age"
                  inputType="number"
                  min={1}
                  max={120}
                  value={editAge}
                  onChange={(e) => setEditAge(e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value) || 0))}
                  placeholder="e.g. 35"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <Input
                label="Injury / Pain Location"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                placeholder="e.g. Right shoulder, Knee"
              />
              <Input
                label="Injury / Condition Type"
                value={editType}
                onChange={(e) => setEditType(e.target.value)}
                placeholder="e.g. Rotator cuff strain"
              />
            </div>

            <Input
              label="Condition Duration"
              value={editDuration}
              onChange={(e) => setEditDuration(e.target.value)}
              placeholder="e.g. 2–4 weeks, Chronic"
            />

            <Input
              label="Movement Limitations"
              value={editLimitations}
              onChange={(e) => setEditLimitations(e.target.value)}
              placeholder="e.g. Limited overhead reach, pain with full extension"
              helperText="Separate multiple limitations with commas"
            />

            <Input
              label="Description of Symptoms"
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              placeholder="Describe where it hurts and any diagnosis given by your physician"
              multiline
              rows={3}
            />

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#DFE8E2]">
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setShowEditProfileModal(false)}
                disabled={savingProfile}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={savingProfile}
              >
                Save Profile Details
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </div>
  )
}
