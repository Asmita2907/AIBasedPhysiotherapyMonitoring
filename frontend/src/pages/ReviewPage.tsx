import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AngleChart from '../components/AngleChart'
import SkeletonReplay from '../components/SkeletonReplay'
import { getExerciseDetector } from '../exercise/registry'
import { backend, type QueueItem, type Verdict } from '../data'
import { formatDate, formatExerciseName, formatPatientName, pct } from './format'
import { getVideoUrl } from '../utils/supabaseStorage'
import {
  ArrowLeft,
  Video,
  ShieldCheck,
  Sparkles,
  Send,
} from 'lucide-react'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import Badge from '../components/ui/Badge'

export default function ReviewPage() {
  const { repId } = useParams()
  const navigate = useNavigate()
  const [item, setItem] = useState<QueueItem | null>(null)
  const [error, setError] = useState('')
  const [cursor, setCursor] = useState(0)
  const [verdict, setVerdict] = useState<Verdict | ''>('')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [videoError, setVideoError] = useState('')
  const onTime = useCallback((ms: number) => setCursor(ms), [])

  useEffect(() => {
    if (repId) backend.getQueueItem(repId).then(setItem).catch((e) => setError(e.message))
  }, [repId])

  useEffect(() => {
    let cancelled = false
    const path = item?.session.video_storage_path
    if (!path || backend.mode !== 'supabase') {
      setVideoUrl(null)
      return
    }
    getVideoUrl(path)
      .then((url) => {
        if (!cancelled) {
          setVideoUrl(url)
          setVideoError('')
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setVideoError(err instanceof Error ? err.message : 'Could not load session video.')
      })
    return () => {
      cancelled = true
    }
  }, [item?.session.video_storage_path])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!repId || !verdict) return
    setBusy(true)
    setError('')
    try {
      await backend.submitReview(repId, verdict, comment.trim())
      navigate('/physio-dashboard?tab=reviewed')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }

  if (error && !item) {
    return (
      <div className="p-8 text-center">
        <div className="max-w-md mx-auto p-4 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl text-[#C44545] text-sm">
          {error}
        </div>
      </div>
    )
  }

  if (!item) {
    return (
      <div className="p-12 text-center text-sm text-[#64756E]">
        Loading flagged repetition records...
      </div>
    )
  }

  const { rep, session, patient } = item
  const frames = rep.frames ?? []
  const m = rep.metrics

  const detector = getExerciseDetector(session.exercise, { side: session.side, aspect: m.aspect })
  const thresholds = detector.getThresholds()
  const primaryAngleLabel = detector.getPrimaryAngleName()
  const secondaryAngleLabel = detector.getSecondaryAngleName()

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#DFE8E2]">
        <div className="flex items-center gap-3">
          <Link
            to="/physio-dashboard?tab=pending"
            className="p-2 text-[#64756E] hover:text-[#172B26] hover:bg-white rounded-lg border border-[#DFE8E2] transition-colors"
            title="Back to queue"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[#172B26]">
                Rep #{rep.rep_index} Evaluation &mdash; {formatPatientName(patient)}
              </h1>
              <Badge variant="warning" size="sm">Flagged Rep</Badge>
            </div>
            <p className="text-xs text-[#64756E]">
              {formatExerciseName(session.exercise, session.side)} &middot; Performed {formatDate(rep.created_at)}
            </p>
          </div>
        </div>

        <Link
          to={`/physio/patient/${patient.id}`}
          className="text-xs font-semibold text-[#176B52] hover:underline"
        >
          View Patient Full History &rarr;
        </Link>
      </div>

      {/* Session AI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card variant="bordered" className="p-4.5">
          <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-0.5">Total Reps</span>
          <p className="text-2xl font-extrabold text-[#172B26]">{session.total_reps}</p>
          <p className="text-[11px] text-[#64756E]">Set volume</p>
        </Card>

        <Card variant="bordered" className="p-4.5">
          <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-0.5">AI Score</span>
          <p className="text-2xl font-extrabold text-[#23845D]">
            {session.total_reps ? Math.round((session.correct_reps / session.total_reps) * 100) : 0}%
          </p>
          <p className="text-[11px] text-[#64756E]">Baseline accuracy</p>
        </Card>

        <Card variant="bordered" className="p-4.5">
          <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-0.5">Flagged</span>
          <p className="text-2xl font-extrabold text-[#B7791F]">{session.flagged_reps}</p>
          <p className="text-[11px] text-[#64756E]">Sent to review queue</p>
        </Card>

        <Card variant="bordered" className="p-4.5">
          <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-0.5">Confidence</span>
          <p className="text-2xl font-extrabold text-[#238A83]">
            {session.avg_confidence === null ? '—' : pct(session.avg_confidence)}
          </p>
          <p className="text-[11px] text-[#64756E]">Tracking confidence</p>
        </Card>
      </div>

      {/* Video Recording if available */}
      {session.video_storage_path && (
        <Card variant="bordered" className="p-6">
          <div className="flex items-center gap-2 mb-3">
            <Video className="w-5 h-5 text-[#176B52]" />
            <h3 className="font-bold text-sm text-[#172B26] uppercase tracking-wider">
              Recorded Patient Exercise Clip
            </h3>
            <Badge variant="mint" size="sm">Private Storage</Badge>
          </div>
          {videoUrl ? (
            <div className="max-w-2xl">
              <video controls className="w-full rounded-xl bg-black shadow-md max-h-[440px]" src={videoUrl}>
                Your browser does not support video playback.
              </video>
            </div>
          ) : (
            <p className="text-xs text-[#64756E] italic bg-[#FAFDFB] p-4 rounded-xl border border-[#DFE8E2]">
              {videoError || 'Loading private session recording...'}
            </p>
          )}
        </Card>
      )}

      {/* Biomechanical Replay & Joint Angle Graph */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card variant="bordered" className="p-6">
          <h3 className="font-bold text-sm text-[#172B26] uppercase tracking-wider mb-3">
            Biomechanical Skeleton Replay
          </h3>
          {frames.length ? (
            <SkeletonReplay
              frames={frames}
              side={session.side}
              aspect={m.aspect ?? 4 / 3}
              onTimeChange={onTime}
              angleLabel={primaryAngleLabel}
            />
          ) : (
            <div className="p-8 text-center text-xs text-[#64756E] bg-[#FAFDFB] rounded-xl border border-[#DFE8E2]">
              No pose coordinate frames were captured for this repetition.
            </div>
          )}
        </Card>

        <Card variant="bordered" className="p-6">
          <h3 className="font-bold text-sm text-[#172B26] uppercase tracking-wider mb-3">
            Joint Angle Telemetry
          </h3>
          <AngleChart frames={frames} cursorMs={cursor} thresholds={thresholds} />
          <div className="flex items-center gap-4 text-xs text-[#64756E] my-3">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1 bg-[#238A83] rounded-sm"></span>
              <span>{primaryAngleLabel}</span>
            </span>
            {secondaryAngleLabel && (
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-1 bg-[#176B52] rounded-sm"></span>
                <span>{secondaryAngleLabel}</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-3 border-t border-[#DFE8E2] text-xs">
            <div>
              <span className="text-[#64756E] block">Primary Peak Angle:</span>
              <span className="font-bold text-[#172B26]">
                {m.primaryMaxAngle ?? m.maxElbowAngle ?? m.minElbowAngle}°
              </span>
            </div>
            <div>
              <span className="text-[#64756E] block">Baseline Return:</span>
              <span className="font-bold text-[#172B26]">
                {m.primaryMinAngle ?? m.minElbowAngle}°
              </span>
            </div>
            <div>
              <span className="text-[#64756E] block">Repetition Duration:</span>
              <span className="font-bold text-[#172B26]">{(m.durationMs / 1000).toFixed(1)}s</span>
            </div>
            <div>
              <span className="text-[#64756E] block">Tracking Visibility:</span>
              <span className="font-bold text-[#172B26]">{pct(m.visibility)}</span>
            </div>
          </div>
        </Card>
      </div>

      {/* AI Automated Observation Card */}
      <Card variant="bordered" className="p-6 bg-[#FAFDFB]">
        <div className="flex items-center gap-2 mb-2">
          <Sparkles className="w-4 h-4 text-[#176B52]" />
          <h3 className="font-bold text-xs text-[#172B26] uppercase tracking-wider">
            AI Automated Observations &amp; Threshold Detection
          </h3>
          <Badge variant={rep.is_correct ? 'success' : 'error'} size="sm">
            {rep.is_correct ? 'AI: Passed' : 'AI: Triggered Flag'}
          </Badge>
          <span className="text-xs text-[#64756E]">Confidence {pct(rep.confidence)}</span>
        </div>
        <ul className="space-y-1.5 text-xs text-[#172B26] list-disc list-inside">
          {rep.feedback.map((f) => (
            <li key={f.code}>{f.message}</li>
          ))}
        </ul>
      </Card>

      {/* Physiotherapist Review Form */}
      <Card variant="bordered" className="p-7">
        <div className="flex items-center gap-2.5 mb-2">
          <ShieldCheck className="w-5 h-5 text-[#176B52]" />
          <h2 className="text-lg font-bold text-[#172B26]">Physiotherapist Clinical Assessment</h2>
        </div>
        <p className="text-xs text-[#64756E] mb-6">
          Submit your clinical evaluation. Your verdict and corrective guidance will be published to the patient's recovery dashboard.
        </p>

        {rep.review ? (
          <div className="bg-[#FAFDFB] p-5 rounded-xl border border-[#DFE8E2] space-y-3">
            <div className="flex items-center justify-between">
              <Badge variant={rep.review.verdict === 'correct' ? 'success' : 'error'} size="md">
                Verdict: {rep.review.verdict === 'correct' ? '✓ Clinically Approved' : '⚠ Correction Required'}
              </Badge>
              <span className="text-xs text-[#64756E]">
                Submitted {formatDate(rep.review.created_at)}
              </span>
            </div>
            {rep.review.comment && (
              <div>
                <p className="text-xs font-bold text-[#64756E] uppercase tracking-wider mb-1">
                  Published Clinical Notes:
                </p>
                <p className="text-sm text-[#172B26] italic bg-white p-3 rounded-lg border border-[#DFE8E2]">
                  "{rep.review.comment}"
                </p>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-5">
            <div>
              <label className="text-xs font-bold text-[#64756E] uppercase tracking-wider block mb-2">
                Select Clinical Verdict *
              </label>
              <div className="grid sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setVerdict('correct')}
                  className={`p-4 rounded-xl border-2 text-left font-bold text-sm transition-all flex items-center gap-3 ${
                    verdict === 'correct'
                      ? 'border-[#23845D] bg-[#EAF5EE] text-[#23845D]'
                      : 'border-[#DFE8E2] bg-white text-[#172B26] hover:bg-[#FAFDFB]'
                  }`}
                >
                  <span className="w-6 h-6 rounded-full bg-white border border-current flex items-center justify-center shrink-0">
                    {verdict === 'correct' ? '✓' : ''}
                  </span>
                  <div>
                    <p className="font-bold">Approve Form</p>
                    <p className="text-xs font-normal opacity-80">Movement was safe and within physiological bounds.</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setVerdict('incorrect')}
                  className={`p-4 rounded-xl border-2 text-left font-bold text-sm transition-all flex items-center gap-3 ${
                    verdict === 'incorrect'
                      ? 'border-[#C44545] bg-[#FDF2F2] text-[#C44545]'
                      : 'border-[#DFE8E2] bg-white text-[#172B26] hover:bg-[#FAFDFB]'
                  }`}
                >
                  <span className="w-6 h-6 rounded-full bg-white border border-current flex items-center justify-center shrink-0">
                    {verdict === 'incorrect' ? '✕' : ''}
                  </span>
                  <div>
                    <p className="font-bold">Correction Required</p>
                    <p className="text-xs font-normal opacity-80">Movement compromised alignment or joint angle.</p>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-[#64756E] uppercase tracking-wider block mb-1.5">
                Guidance &amp; Corrective Instruction for Patient
              </label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Explain the joint compensation, offer postural cues, or reinforce good form..."
                rows={3}
                className="w-full text-sm p-3 border border-[#DFE8E2] rounded-xl focus:outline-none focus:border-[#176B52] focus:ring-2 focus:ring-[#176B52]/20"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#DFE8E2]">
              <Link to="/physio-dashboard?tab=pending">
                <Button variant="outline" size="md">
                  Cancel
                </Button>
              </Link>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={busy || !verdict}
                loading={busy}
                rightIcon={<Send className="w-3.5 h-3.5" />}
              >
                Submit Professional Review
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  )
}
