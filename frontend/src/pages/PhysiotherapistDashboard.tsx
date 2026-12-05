import { useCallback, useEffect, useState, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Users,
  Clock,
  CheckCircle,
  Dumbbell,
  Search,
  ArrowRight,
  ShieldCheck,
  Award,
  Activity,
  AlertCircle,
  Video,
  RefreshCw,
  Edit3,
} from 'lucide-react'
import {
  backend,
  type AssignedPatient,
  type AssignedSessionItem,
  type QueueItem,
} from '../data'
import { useAuth } from '../auth/AuthContext'
import { formatDate, formatExerciseName, formatPatientName, pct } from './format'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Input from '../components/ui/Input'
import Badge from '../components/ui/Badge'
import EmptyState from '../components/ui/EmptyState'
import Modal from '../components/ui/Modal'

type DashboardTab = 'overview' | 'patients' | 'pending' | 'reviewed' | 'profile'

const TABS: DashboardTab[] = ['overview', 'patients', 'pending', 'reviewed', 'profile']

function parseTab(value: string | null): DashboardTab {
  return TABS.includes(value as DashboardTab) ? (value as DashboardTab) : 'overview'
}

function reviewStatusLabel(status: AssignedSessionItem['reviewStatus'], pending: number) {
  if (status === 'pending') return pending === 1 ? '1 pending review' : `${pending} pending reviews`
  if (status === 'reviewed') return 'Reviewed'
  return 'No review required'
}

export default function PhysiotherapistDashboard() {
  const { profile, refresh } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = parseTab(searchParams.get('tab'))
  const setActiveTab = (tab: DashboardTab) => {
    setSearchParams(tab === 'overview' ? {} : { tab }, { replace: true })
  }

  const [patients, setPatients] = useState<AssignedPatient[] | null>(null)
  const [pendingQueue, setPendingQueue] = useState<QueueItem[] | null>(null)
  const [reviewedQueue, setReviewedQueue] = useState<QueueItem[] | null>(null)
  const [recentWorkouts, setRecentWorkouts] = useState<AssignedSessionItem[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [patientsError, setPatientsError] = useState('')
  const [pendingError, setPendingError] = useState('')
  const [reviewedError, setReviewedError] = useState('')
  const [workoutsError, setWorkoutsError] = useState('')

  const [patientSearch, setPatientSearch] = useState('')
  const [patientFilter, setPatientFilter] = useState<'all' | 'needs_review' | 'has_sessions' | 'no_sessions'>('all')
  const [patientSort, setPatientSort] = useState<'name' | 'assigned' | 'pending' | 'activity'>('assigned')

  // Edit profile state
  const [showEditProfile, setShowEditProfile] = useState(false)
  const [editName, setEditName] = useState('')
  const [editQual, setEditQual] = useState('')
  const [editSpec, setEditSpec] = useState('')
  const [editExp, setEditExp] = useState(0)
  const [editBio, setEditBio] = useState('')
  const [editReg, setEditReg] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileSuccess, setProfileSuccess] = useState('')
  const [profileError, setProfileError] = useState('')

  const openEditProfile = () => {
    setEditName(profile?.full_name || '')
    setEditQual(profile?.physio_details?.qualification || '')
    setEditSpec(profile?.physio_details?.specialization || '')
    setEditExp(
      typeof profile?.physio_details?.experienceYears === 'number'
        ? profile.physio_details.experienceYears
        : parseInt(String(profile?.physio_details?.experienceYears)) || 0
    )
    setEditBio(profile?.physio_details?.biography || '')
    setEditReg(profile?.physio_details?.registration || '')
    setProfileSuccess('')
    setProfileError('')
    setShowEditProfile(true)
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
      await backend.updatePhysioProfile({
        full_name: editName.trim(),
        qualification: editQual.trim(),
        specialization: editSpec.trim(),
        experienceYears: editExp,
        biography: editBio.trim(),
        registration: editReg.trim(),
      })
      await refresh()
      setProfileSuccess('Professional profile updated successfully.')
      setShowEditProfile(false)
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Could not update profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    setPatientsError('')
    setPendingError('')
    setReviewedError('')
    setWorkoutsError('')

    const [patientsResult, pendingResult, reviewedResult, workoutsResult] = await Promise.allSettled([
      backend.listAssignedPatients(),
      backend.listReviewQueue('pending'),
      backend.listReviewQueue('reviewed'),
      backend.listAssignedSessions(),
    ])

    if (patientsResult.status === 'fulfilled') setPatients(patientsResult.value)
    else {
      setPatients([])
      setPatientsError(
        patientsResult.reason instanceof Error
          ? patientsResult.reason.message
          : 'Could not load assigned patients.'
      )
    }

    if (pendingResult.status === 'fulfilled') setPendingQueue(pendingResult.value)
    else {
      setPendingQueue([])
      setPendingError(
        pendingResult.reason instanceof Error
          ? pendingResult.reason.message
          : 'Could not load pending reviews.'
      )
    }

    if (reviewedResult.status === 'fulfilled') setReviewedQueue(reviewedResult.value)
    else {
      setReviewedQueue([])
      setReviewedError(
        reviewedResult.reason instanceof Error
          ? reviewedResult.reason.message
          : 'Could not load reviewed history.'
      )
    }

    if (workoutsResult.status === 'fulfilled') setRecentWorkouts(workoutsResult.value)
    else {
      setRecentWorkouts([])
      setWorkoutsError(
        workoutsResult.reason instanceof Error
          ? workoutsResult.reason.message
          : 'Could not load recent patient workouts.'
      )
    }

    const failures = [patientsResult, pendingResult, reviewedResult, workoutsResult].filter(
      (r) => r.status === 'rejected'
    )
    if (failures.length === 4) {
      setError(
        'Could not load physiotherapist dashboard data. Check your connection and that the latest Supabase migration has been applied.'
      )
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const stats = useMemo(() => {
    const patientList = patients ?? []
    const pending = pendingQueue ?? []
    const reviewed = reviewedQueue ?? []
    return {
      totalPatients: patientList.length,
      activePatients: patientList.filter((p) => p.total_sessions > 0).length,
      pendingReviews: pending.length,
      completedReviews: reviewed.length,
      totalSessions: patientList.reduce((acc, p) => acc + p.total_sessions, 0),
      recentReviews: reviewed
        .slice()
        .sort((a, b) =>
          (b.rep.review?.created_at ?? '').localeCompare(a.rep.review?.created_at ?? '')
        )
        .slice(0, 5)
        .map(({ rep, session, patient }) => ({
          repId: rep.id,
          repIndex: rep.rep_index,
          patientName: formatPatientName(patient),
          exercise: formatExerciseName(session.exercise, session.side),
          verdict: rep.review?.verdict ?? (rep.is_correct ? 'correct' : 'incorrect'),
          comment: rep.review?.comment || '',
          reviewedAt: rep.review?.created_at || rep.created_at,
        })),
    }
  }, [patients, pendingQueue, reviewedQueue])

  // Filtered & sorted patients
  const filteredPatients = useMemo(() => {
    if (!patients) return []
    return patients
      .filter((p) => {
        const matchesSearch =
          p.full_name.toLowerCase().includes(patientSearch.toLowerCase()) ||
          (p.email && p.email.toLowerCase().includes(patientSearch.toLowerCase()))
        if (!matchesSearch) return false

        if (patientFilter === 'needs_review') return p.pending_reviews > 0
        if (patientFilter === 'has_sessions') return p.total_sessions > 0
        if (patientFilter === 'no_sessions') return p.total_sessions === 0
        return true
      })
      .sort((a, b) => {
        if (patientSort === 'name') return a.full_name.localeCompare(b.full_name)
        if (patientSort === 'pending') return b.pending_reviews - a.pending_reviews
        if (patientSort === 'activity') return (b.last_activity ?? '').localeCompare(a.last_activity ?? '')
        return b.assigned_at.localeCompare(a.assigned_at)
      })
  }, [patients, patientSearch, patientFilter, patientSort])

  const physioDetails = profile?.physio_details

  return (
    <div className="min-h-screen bg-[#F7F9F8]">
      {/* Top Clinical Header */}
      <div className="bg-white border-b border-[#DFE8E2]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge variant="mint" size="sm">Clinician Workspace</Badge>
                <span className="text-xs text-[#64756E]">• Medical Supervision Portal</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#172B26]">
                Dr. {profile?.full_name || 'Physiotherapist'}
              </h1>
              <p className="text-sm text-[#64756E] mt-0.5">
                Monitor assigned rehabilitation patients, inspect flagged movements, and publish clinical guidance.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadDashboard()}
                leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
              >
                Refresh Data
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setActiveTab('pending')}
                leftIcon={<Clock className="w-3.5 h-3.5" />}
              >
                Review Queue ({stats.pendingReviews})
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <div className="bg-white border-b border-[#DFE8E2] sticky top-16 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex space-x-6 sm:space-x-8 overflow-x-auto no-scrollbar">
            <button
              type="button"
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
              type="button"
              onClick={() => setActiveTab('patients')}
              className={`py-3.5 px-1 border-b-2 font-semibold text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === 'patients'
                  ? 'border-[#176B52] text-[#176B52]'
                  : 'border-transparent text-[#64756E] hover:text-[#172B26]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Assigned Patients</span>
              <Badge variant="neutral" size="sm">{stats.totalPatients}</Badge>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`py-3.5 px-1 border-b-2 font-semibold text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === 'pending'
                  ? 'border-[#176B52] text-[#176B52]'
                  : 'border-transparent text-[#64756E] hover:text-[#172B26]'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Pending Reviews</span>
              {stats.pendingReviews > 0 && (
                <Badge variant="warning" size="sm">{stats.pendingReviews}</Badge>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reviewed')}
              className={`py-3.5 px-1 border-b-2 font-semibold text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === 'reviewed'
                  ? 'border-[#176B52] text-[#176B52]'
                  : 'border-transparent text-[#64756E] hover:text-[#172B26]'
              }`}
            >
              <CheckCircle className="w-4 h-4" />
              <span>Reviewed Sessions</span>
              <Badge variant="success" size="sm">{stats.completedReviews}</Badge>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`py-3.5 px-1 border-b-2 font-semibold text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === 'profile'
                  ? 'border-[#176B52] text-[#176B52]'
                  : 'border-transparent text-[#64756E] hover:text-[#172B26]'
              }`}
            >
              <Award className="w-4 h-4" />
              <span>Clinical Profile</span>
            </button>
          </nav>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {(error || patientsError || pendingError || reviewedError || workoutsError) && (
          <div className="mb-6 p-4 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl text-[#C44545] text-xs sm:text-sm space-y-1 font-medium">
            {error && <p>{error}</p>}
            {patientsError && <p>{patientsError}</p>}
            {pendingError && <p>{pendingError}</p>}
            {reviewedError && <p>{reviewedError}</p>}
            {workoutsError && <p>{workoutsError}</p>}
          </div>
        )}

        {loading && (
          <div className="py-12 text-center text-sm text-[#64756E]">
            Loading clinical records and patient data...
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {!loading && activeTab === 'overview' && (
          <div className="space-y-8">
            {/* Urgent Review Alert Banner */}
            {stats.pendingReviews > 0 && (
              <div className="p-4.5 bg-[#FEF7ED] border border-[#B7791F]/30 rounded-xl flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-[#B7791F]/20 flex items-center justify-center text-[#B7791F] shrink-0">
                    <AlertCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#172B26]">
                      {stats.pendingReviews} repetition{stats.pendingReviews === 1 ? '' : 's'} awaiting your clinical review
                    </h4>
                    <p className="text-xs text-[#64756E] mt-0.5">
                      Flagged repetitions require joint-angle inspection and corrective patient feedback.
                    </p>
                  </div>
                </div>
                <Button variant="primary" size="sm" onClick={() => setActiveTab('pending')}>
                  Open Review Queue &rarr;
                </Button>
              </div>
            )}

            {/* Metrics Overview Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card variant="bordered" className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-[#64756E] uppercase tracking-wider">Total Patients</span>
                  <div className="w-8 h-8 rounded-lg bg-[#F2F8F5] border border-[#C3DFD5] text-[#176B52] flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-3xl font-extrabold text-[#172B26]">{stats.totalPatients}</p>
                <p className="text-xs text-[#64756E] mt-0.5">Assigned to your care</p>
              </Card>

              <Card variant="bordered" className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-[#64756E] uppercase tracking-wider">Active Patients</span>
                  <div className="w-8 h-8 rounded-lg bg-[#F0F9F8] border border-[#ABDED8] text-[#238A83] flex items-center justify-center">
                    <Activity className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-3xl font-extrabold text-[#238A83]">{stats.activePatients}</p>
                <p className="text-xs text-[#64756E] mt-0.5">Have completed sessions</p>
              </Card>

              <Card variant="bordered" className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-[#64756E] uppercase tracking-wider">Pending Reviews</span>
                  <div className="w-8 h-8 rounded-lg bg-[#FEF7ED] border border-[#B7791F]/20 text-[#B7791F] flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-3xl font-extrabold text-[#B7791F]">{stats.pendingReviews}</p>
                <p className="text-xs text-[#64756E] mt-0.5">Awaiting physician input</p>
              </Card>

              <Card variant="bordered" className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-[#64756E] uppercase tracking-wider">Completed</span>
                  <div className="w-8 h-8 rounded-lg bg-[#EAF5EE] border border-[#23845D]/20 text-[#23845D] flex items-center justify-center">
                    <CheckCircle className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-3xl font-extrabold text-[#23845D]">{stats.completedReviews}</p>
                <p className="text-xs text-[#64756E] mt-0.5">Assessments published</p>
              </Card>
            </div>

            {/* 2-Column Clinical Feeds */}
            <div className="grid lg:grid-cols-2 gap-8">
              {/* Recent Patient Workouts */}
              <Card variant="bordered" className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-[#172B26] text-base flex items-center gap-2">
                    <Dumbbell className="w-4 h-4 text-[#176B52]" />
                    Recent Patient Exercise Sessions
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('patients')}
                    className="text-xs text-[#176B52] font-bold hover:underline"
                  >
                    View All &rarr;
                  </button>
                </div>

                {!recentWorkouts || recentWorkouts.length === 0 ? (
                  <div className="py-8 text-center text-[#64756E] text-xs">
                    No exercise sessions recorded yet by assigned patients.
                  </div>
                ) : (
                  <div className="divide-y divide-[#DFE8E2]">
                    {recentWorkouts.slice(0, 6).map(({ session, patient, pendingReviews, reviewStatus, hasVideo }) => (
                      <div key={session.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <Link
                            to={`/physio/patient/${patient.id}`}
                            className="font-bold text-[#172B26] hover:text-[#176B52] transition-colors text-sm"
                          >
                            {formatPatientName(patient)}
                          </Link>
                          <p className="text-xs text-[#64756E] mt-0.5">
                            {formatExerciseName(session.exercise, session.side)} &middot; {formatDate(session.started_at)} &middot; {session.total_reps} reps
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[11px] text-[#64756E]">
                              {reviewStatusLabel(reviewStatus, pendingReviews)}
                            </span>
                            {hasVideo && (
                              <Badge variant="mint" size="sm" icon={<Video className="w-3 h-3" />}>
                                Video
                              </Badge>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[#238A83] bg-[#F0F9F8] border border-[#ABDED8] px-2.5 py-1 rounded-full">
                            AI: {session.total_reps ? Math.round((session.correct_reps / session.total_reps) * 100) : 0}%
                          </span>
                          <Link
                            to={`/physio/patient/${patient.id}`}
                            className="p-1.5 text-[#64756E] hover:text-[#176B52] rounded-lg hover:bg-[#F2F8F5] transition-colors"
                            title="Open patient records"
                          >
                            <ArrowRight className="w-4 h-4" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Recent Clinical Reviews */}
              <Card variant="bordered" className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-[#172B26] text-base flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#23845D]" />
                    Recently Published Feedback
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('reviewed')}
                    className="text-xs text-[#176B52] font-bold hover:underline"
                  >
                    View History &rarr;
                  </button>
                </div>

                {!stats.recentReviews.length ? (
                  <div className="py-8 text-center text-[#64756E] text-xs">
                    No clinical reviews completed yet. Flagged reps will appear in Pending Reviews.
                  </div>
                ) : (
                  <div className="divide-y divide-[#DFE8E2]">
                    {stats.recentReviews.map((rev) => (
                      <div key={rev.repId} className="py-3">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-[#172B26] text-xs sm:text-sm">
                            {rev.patientName} &mdash; {rev.exercise} (Rep #{rev.repIndex})
                          </span>
                          <Badge variant={rev.verdict === 'correct' ? 'success' : 'warning'} size="sm">
                            {rev.verdict === 'correct' ? '✓ Approved' : '⚠ Correction'}
                          </Badge>
                        </div>
                        <p className="text-xs text-[#64756E] italic line-clamp-1 bg-[#FAFDFB] p-2 rounded-lg border border-[#DFE8E2]">
                          "{rev.comment || 'Verified by physiotherapist.'}"
                        </p>
                        <span className="text-[10px] text-[#64756E] mt-1 block">
                          Published {new Date(rev.reviewedAt).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}

        {/* TAB 2: MY PATIENTS */}
        {!loading && activeTab === 'patients' && (
          <div className="space-y-6">
            {/* Search, Filter, Sort Controls */}
            <Card variant="bordered" className="p-4 bg-white">
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#64756E] absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search patients by name or email..."
                    value={patientSearch}
                    onChange={(e) => setPatientSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-[#DFE8E2] rounded-lg focus:outline-none focus:border-[#176B52] focus:ring-2 focus:ring-[#176B52]/20"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex bg-[#F2F8F5] p-1 rounded-lg text-xs font-semibold border border-[#DFE8E2]">
                    <button
                      type="button"
                      onClick={() => setPatientFilter('all')}
                      className={`px-3 py-1 rounded-md transition-colors ${
                        patientFilter === 'all'
                          ? 'bg-white shadow-xs text-[#176B52]'
                          : 'text-[#64756E] hover:text-[#172B26]'
                      }`}
                    >
                      All ({patients?.length ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPatientFilter('needs_review')}
                      className={`px-3 py-1 rounded-md transition-colors ${
                        patientFilter === 'needs_review'
                          ? 'bg-white shadow-xs text-[#B7791F]'
                          : 'text-[#64756E] hover:text-[#172B26]'
                      }`}
                    >
                      Needs Review ({patients?.filter((p) => p.pending_reviews > 0).length ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPatientFilter('has_sessions')}
                      className={`px-3 py-1 rounded-md transition-colors ${
                        patientFilter === 'has_sessions'
                          ? 'bg-white shadow-xs text-[#238A83]'
                          : 'text-[#64756E] hover:text-[#172B26]'
                      }`}
                    >
                      Active ({patients?.filter((p) => p.total_sessions > 0).length ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPatientFilter('no_sessions')}
                      className={`px-3 py-1 rounded-md transition-colors ${
                        patientFilter === 'no_sessions'
                          ? 'bg-white shadow-xs text-[#172B26]'
                          : 'text-[#64756E] hover:text-[#172B26]'
                      }`}
                    >
                      New ({patients?.filter((p) => p.total_sessions === 0).length ?? 0})
                    </button>
                  </div>

                  <select
                    value={patientSort}
                    onChange={(e) => setPatientSort(e.target.value as 'name' | 'assigned' | 'pending' | 'activity')}
                    className="text-xs border border-[#DFE8E2] rounded-lg px-3 py-2 bg-white focus:outline-none focus:border-[#176B52] focus:ring-2 focus:ring-[#176B52]/20"
                  >
                    <option value="assigned">Sort: Assignment Date</option>
                    <option value="name">Sort: Patient Name</option>
                    <option value="pending">Sort: Pending Reviews</option>
                    <option value="activity">Sort: Recent Activity</option>
                  </select>
                </div>
              </div>
            </Card>

            {filteredPatients.length === 0 ? (
              <EmptyState
                icon={<Users className="w-7 h-7" />}
                title="No Patients Found"
                description={
                  patientSearch
                    ? 'No patients matched your current search filters.'
                    : 'When patients register and choose you as their physiotherapist, they will appear in this workspace.'
                }
              />
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredPatients.map((patient) => (
                  <Card
                    key={patient.id}
                    variant="bordered"
                    className="p-5 hover:shadow-md transition-shadow flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div>
                          <h3 className="font-bold text-[#172B26] text-base">{formatPatientName(patient)}</h3>
                          <p className="text-xs text-[#64756E]">{patient.email || 'No email registered'}</p>
                        </div>
                        {patient.status === 'needs_review' ? (
                          <Badge variant="warning" size="sm" icon={<Clock className="w-3 h-3" />}>
                            {patient.pending_reviews} Pending
                          </Badge>
                        ) : patient.status === 'up_to_date' ? (
                          <Badge variant="success" size="sm" icon={<CheckCircle className="w-3 h-3" />}>
                            Up to Date
                          </Badge>
                        ) : (
                          <Badge variant="neutral" size="sm">
                            New Patient
                          </Badge>
                        )}
                      </div>

                      {/* Injury / Condition information */}
                      <div className="bg-[#FAFDFB] p-3 rounded-xl border border-[#DFE8E2] text-xs space-y-1 mb-4">
                        <div className="flex justify-between">
                          <span className="text-[#64756E]">Condition:</span>
                          <span className="font-semibold text-[#172B26] capitalize">
                            {patient.injury_location ? `${patient.injury_location} (${patient.injury_type || 'Rehab'})` : 'General Physiotherapy'}
                          </span>
                        </div>
                        {patient.duration && (
                          <div className="flex justify-between">
                            <span className="text-[#64756E]">Duration:</span>
                            <span className="font-medium text-[#172B26]">{patient.duration.replace(/_/g, ' ')}</span>
                          </div>
                        )}
                      </div>

                      {/* Patient Stats */}
                      <div className="grid grid-cols-2 gap-2 text-xs py-2 border-t border-[#DFE8E2]">
                        <div>
                          <span className="text-[#64756E] block text-[11px]">Total Sessions</span>
                          <span className="font-extrabold text-[#172B26] text-sm">{patient.total_sessions}</span>
                        </div>
                        <div>
                          <span className="text-[#64756E] block text-[11px]">Last Activity</span>
                          <span className="font-bold text-[#172B26] text-xs">
                            {patient.last_activity ? new Date(patient.last_activity).toLocaleDateString() : 'Never'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#DFE8E2]">
                      <Link to={`/physio/patient/${patient.id}`} className="w-full block">
                        <Button variant="primary" size="sm" fullWidth rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
                          Open Patient Workspace
                        </Button>
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PENDING REVIEWS QUEUE */}
        {!loading && activeTab === 'pending' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="text-xl font-bold text-[#172B26]">Repetitions Awaiting Clinical Review</h2>
                <p className="text-xs text-[#64756E]">Inspect joint-angles, skeleton replays, and validate form</p>
              </div>
              <Badge variant="warning" size="md">{pendingQueue?.length ?? 0} Pending</Badge>
            </div>

            {!pendingQueue || pendingQueue.length === 0 ? (
              <EmptyState
                icon={<CheckCircle className="w-7 h-7" />}
                title="Review Queue Clear!"
                description="All flagged repetitions have been evaluated. Newly flagged repetitions will appear here as patients train."
              />
            ) : (
              <Card variant="bordered" className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#FAFDFB] border-b border-[#DFE8E2]">
                      <tr>
                        <th className="py-3 px-4 text-xs font-bold text-[#64756E] uppercase tracking-wider">Patient</th>
                        <th className="py-3 px-4 text-xs font-bold text-[#64756E] uppercase tracking-wider">Exercise</th>
                        <th className="py-3 px-4 text-xs font-bold text-[#64756E] uppercase tracking-wider">Rep #</th>
                        <th className="py-3 px-4 text-xs font-bold text-[#64756E] uppercase tracking-wider">AI Detection</th>
                        <th className="py-3 px-4 text-xs font-bold text-[#64756E] uppercase tracking-wider">Confidence</th>
                        <th className="py-3 px-4 text-xs font-bold text-[#64756E] uppercase tracking-wider">Flagged At</th>
                        <th className="py-3 px-4 text-xs font-bold text-[#64756E] uppercase tracking-wider text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DFE8E2]">
                      {pendingQueue.map(({ rep, session, patient }) => (
                        <tr key={rep.id} className="hover:bg-[#F2F8F5]/50 transition-colors">
                          <td className="py-3.5 px-4 font-bold text-[#172B26]">
                            <Link
                              to={`/physio/patient/${patient?.id || rep.patient_id}`}
                              className="text-[#176B52] hover:text-[#125541] hover:underline"
                            >
                              {formatPatientName(patient)}
                            </Link>
                          </td>
                          <td className="py-3.5 px-4 text-[#172B26] font-medium text-xs">
                            {formatExerciseName(session?.exercise || 'bicep_curl', session?.side)}
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-[#172B26] text-xs">
                            Rep #{rep.rep_index}
                          </td>
                          <td className="py-3.5 px-4">
                            <Badge variant={rep.is_correct ? 'success' : 'error'} size="sm">
                              {rep.is_correct ? 'AI: Correct' : 'AI: Needs Correction'}
                            </Badge>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#64756E]">
                            {pct(rep.confidence)}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#64756E]">
                            {formatDate(rep.created_at)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <Link to={`/review/${rep.id}`}>
                              <Button variant="primary" size="sm">
                                Review Rep &rarr;
                              </Button>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </div>
        )}

        {/* TAB 4: REVIEWED HISTORY */}
        {!loading && activeTab === 'reviewed' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="text-xl font-bold text-[#172B26]">Completed Clinical Reviews</h2>
                <p className="text-xs text-[#64756E]">Published feedback sent to patient recovery portals</p>
              </div>
              <Badge variant="success" size="md">{reviewedQueue?.length ?? 0} Completed</Badge>
            </div>

            {!reviewedQueue || reviewedQueue.length === 0 ? (
              <EmptyState
                icon={<Clock className="w-7 h-7" />}
                title="No Completed Reviews"
                description="Reviews you submit from the pending queue will be recorded and archived here."
              />
            ) : (
              <div className="space-y-3">
                {reviewedQueue.map(({ rep, session, patient }) => (
                  <Card key={rep.id} variant="bordered" className="p-4.5 bg-white">
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#DFE8E2]">
                      <div>
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/physio/patient/${patient?.id || rep.patient_id}`}
                            className="font-bold text-[#172B26] hover:text-[#176B52] hover:underline"
                          >
                            {formatPatientName(patient)}
                          </Link>
                          <span className="text-xs text-[#64756E]">
                            &middot; {formatExerciseName(session?.exercise || 'bicep_curl', session?.side)} Rep #{rep.rep_index}
                          </span>
                        </div>
                        <p className="text-xs text-[#64756E] mt-0.5">
                          Reviewed {rep.review ? formatDate(rep.review.created_at) : 'Recently'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Badge
                          variant={rep.review?.verdict === 'correct' ? 'success' : 'warning'}
                          size="sm"
                        >
                          {rep.review?.verdict === 'correct' ? '✓ Approved' : '⚠ Correction Required'}
                        </Badge>
                        <Link to={`/review/${rep.id}`}>
                          <Button variant="outline" size="sm">
                            Inspect
                          </Button>
                        </Link>
                      </div>
                    </div>

                    <div className="mt-3 bg-[#FAFDFB] p-3 rounded-lg border border-[#DFE8E2]">
                      <p className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider mb-0.5">
                        Published Clinical Advice:
                      </p>
                      <p className="text-xs text-[#172B26] italic">
                        "{rep.review?.comment || 'Reviewed and approved by supervising clinician.'}"
                      </p>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: CLINICAL PROFILE */}
        {!loading && activeTab === 'profile' && (
          <Card variant="bordered" className="max-w-2xl mx-auto p-7">
            {profileSuccess && (
              <div className="mb-4 p-3 bg-[#EAF5EE] border border-[#23845D]/25 text-[#23845D] rounded-xl text-xs sm:text-sm font-medium flex items-center justify-between">
                <span>{profileSuccess}</span>
                <button type="button" onClick={() => setProfileSuccess('')} className="font-bold">&times;</button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#DFE8E2] mb-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-[#F2F8F5] border border-[#C3DFD5] flex items-center justify-center text-[#176B52] font-bold text-2xl">
                  {profile?.full_name ? profile.full_name.charAt(0).toUpperCase() : 'D'}
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#172B26]">Dr. {profile?.full_name || 'Physiotherapist'}</h2>
                  <p className="text-xs text-[#64756E]">{profile?.email || 'No email registered'}</p>
                  <Badge variant="mint" size="sm" className="mt-1">
                    Verified Supervising Clinician
                  </Badge>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={openEditProfile}
                leftIcon={<Edit3 className="w-4 h-4 text-[#176B52]" />}
              >
                Edit Profile
              </Button>
            </div>

            <div className="space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-[#FAFDFB] p-3.5 rounded-xl border border-[#DFE8E2]">
                  <span className="text-[11px] text-[#64756E] uppercase font-bold tracking-wider block mb-1">
                    Degree / Qualification
                  </span>
                  <p className="font-bold text-[#172B26]">{physioDetails?.qualification || 'Not specified'}</p>
                </div>
                <div className="bg-[#FAFDFB] p-3.5 rounded-xl border border-[#DFE8E2]">
                  <span className="text-[11px] text-[#64756E] uppercase font-bold tracking-wider block mb-1">
                    Clinical Specialization
                  </span>
                  <p className="font-bold text-[#172B26]">{physioDetails?.specialization || 'Not specified'}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-[#FAFDFB] p-3.5 rounded-xl border border-[#DFE8E2]">
                  <span className="text-[11px] text-[#64756E] uppercase font-bold tracking-wider block mb-1">
                    Clinical Experience
                  </span>
                  <p className="font-bold text-[#172B26]">
                    {physioDetails?.experienceYears ? `${physioDetails.experienceYears} Years` : 'Not specified'}
                  </p>
                </div>
                <div className="bg-[#FAFDFB] p-3.5 rounded-xl border border-[#DFE8E2]">
                  <span className="text-[11px] text-[#64756E] uppercase font-bold tracking-wider block mb-1">
                    Registration / License
                  </span>
                  <p className="font-bold text-[#172B26]">{physioDetails?.registration || 'Not specified'}</p>
                </div>
              </div>

              <div className="bg-[#FAFDFB] p-3.5 rounded-xl border border-[#DFE8E2]">
                <span className="text-[11px] text-[#64756E] uppercase font-bold tracking-wider block mb-1">
                  Professional Biography
                </span>
                <p className="text-xs text-[#172B26] leading-relaxed">
                  {physioDetails?.biography ||
                    'No clinical biography provided. Click "Edit Profile" to add your practice background and rehabilitation approach.'}
                </p>
              </div>
            </div>

            {/* Edit Clinician Profile Modal */}
            <Modal
              isOpen={showEditProfile}
              onClose={() => setShowEditProfile(false)}
              title="Edit Professional Profile"
              subtitle="Update your qualifications, clinical specialization, and biography"
              size="lg"
            >
              {profileError && (
                <div className="mb-4 p-3 bg-[#FDF2F2] border border-[#C44545]/25 text-[#C44545] rounded-xl text-xs font-medium">
                  {profileError}
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <Input
                  label="Full Legal Name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="e.g. Dr. Jane Smith"
                  required
                />

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Degree / Qualification"
                    value={editQual}
                    onChange={(e) => setEditQual(e.target.value)}
                    placeholder="e.g. BPT, MPT Ortho"
                  />
                  <Input
                    label="Specialization"
                    value={editSpec}
                    onChange={(e) => setEditSpec(e.target.value)}
                    placeholder="e.g. Sports Physiotherapy"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Years of Experience"
                    inputType="number"
                    min={0}
                    max={60}
                    value={editExp}
                    onChange={(e) => setEditExp(Math.max(0, parseInt(e.target.value) || 0))}
                  />
                  <Input
                    label="Registration Number"
                    value={editReg}
                    onChange={(e) => setEditReg(e.target.value)}
                    placeholder="e.g. PR-12345"
                  />
                </div>

                <Input
                  label="Professional Biography"
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Brief overview of clinical credentials, treatment philosophy, and special interests."
                  multiline
                  rows={4}
                />

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#DFE8E2]">
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={() => setShowEditProfile(false)}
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
                    Save Changes
                  </Button>
                </div>
              </form>
            </Modal>
          </Card>
        )}
      </div>
    </div>
  )
}
