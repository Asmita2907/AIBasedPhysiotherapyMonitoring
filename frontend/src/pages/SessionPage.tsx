import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { backend, type RepRecord, type SessionRecord } from '../data'
import { formatDate, formatExerciseName, pct } from './format'
import {
  Video,
  Sparkles,
  RotateCcw,
  LayoutDashboard,
  Clock,
} from 'lucide-react'
import { getVideoUrl } from '../utils/supabaseStorage'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import Badge from '../components/ui/Badge'

function ReviewCell({ rep }: { rep: RepRecord }) {
  if (rep.review_status === 'not_required') {
    return <span className="text-xs text-[#64756E]">Not required</span>
  }
  if (!rep.review) {
    return (
      <Badge variant="warning" size="sm" icon={<Clock className="w-3 h-3" />}>
        Pending Physio Review
      </Badge>
    )
  }
  return (
    <div className="space-y-1">
      <Badge variant={rep.review.verdict === 'correct' ? 'success' : 'error'} size="sm">
        {rep.review.verdict === 'correct' ? '✓ Clinician Approved' : '⚠ Correction Recommended'}
      </Badge>
      {rep.review.comment && (
        <p className="text-xs text-[#172B26] italic bg-[#FAFDFB] p-2 rounded border border-[#DFE8E2]">
          "{rep.review.comment}"
        </p>
      )}
    </div>
  )
}

export default function SessionPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const isNew = params.get('new') === '1'
  const [data, setData] = useState<{ session: SessionRecord; reps: RepRecord[] } | null>(null)
  const [error, setError] = useState('')
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [videoError, setVideoError] = useState('')

  useEffect(() => {
    if (id) backend.getSession(id).then(setData).catch((e) => setError(e.message))
  }, [id])

  useEffect(() => {
    let cancelled = false
    const path = data?.session.video_storage_path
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
      .catch((e: unknown) => {
        if (!cancelled) {
          setVideoUrl(null)
          setVideoError(e instanceof Error ? e.message : 'Could not load session video.')
        }
      })

    return () => {
      cancelled = true
    }
  }, [data?.session.video_storage_path])

  if (error) {
    return (
      <div className="p-8 text-center">
        <div className="max-w-md mx-auto p-4 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl text-[#C44545] text-sm">
          {error}
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="p-12 text-center text-sm text-[#64756E]">
        Loading session summary...
      </div>
    )
  }

  const { session, reps } = data
  const accuracy = session.total_reps > 0 ? Math.round((session.correct_reps / session.total_reps) * 100) : 0

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#DFE8E2]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant={isNew ? 'success' : 'mint'} size="sm">
              {isNew ? '🎉 Exercise Completed' : 'Exercise Archive'}
            </Badge>
            <span className="text-xs text-[#64756E]">
              &middot; {formatDate(session.started_at)}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172B26]">
            {formatExerciseName(session.exercise, session.side)} Summary
          </h1>
          <p className="text-xs text-[#64756E] mt-0.5">
            Biomechanical movement log and clinical evaluation review
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to={`/exercise/${session.exercise}/instructions`}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Repeat Exercise
            </Button>
          </Link>
          <Link to="/dashboard">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<LayoutDashboard className="w-3.5 h-3.5" />}
            >
              Dashboard
            </Button>
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card variant="bordered" className="p-5">
          <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-1">
            Total Reps
          </span>
          <p className="text-3xl font-extrabold text-[#172B26]">{session.total_reps}</p>
          <p className="text-xs text-[#64756E] mt-0.5">Attempted repetitions</p>
        </Card>

        <Card variant="bordered" className="p-5">
          <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-1">
            Correct Reps
          </span>
          <p className="text-3xl font-extrabold text-[#23845D]">{session.correct_reps}</p>
          <p className="text-xs text-[#64756E] mt-0.5">{accuracy}% form score</p>
        </Card>

        <Card variant="bordered" className="p-5">
          <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-1">
            Sent to Physio
          </span>
          <p className="text-3xl font-extrabold text-[#B7791F]">{session.flagged_reps}</p>
          <p className="text-xs text-[#64756E] mt-0.5">Flagged for clinician</p>
        </Card>

        <Card variant="bordered" className="p-5">
          <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-1">
            AI Confidence
          </span>
          <p className="text-3xl font-extrabold text-[#238A83]">
            {session.avg_confidence === null ? '—' : pct(session.avg_confidence)}
          </p>
          <p className="text-xs text-[#64756E] mt-0.5">Pose visibility score</p>
        </Card>
      </div>

      {/* Session Video Playback */}
      {session.video_storage_path && (
        <Card variant="bordered" className="p-6">
          <div className="flex items-center gap-2 mb-3">
            <Video className="w-5 h-5 text-[#176B52]" />
            <h2 className="text-base font-bold text-[#172B26]">Recorded Session Video</h2>
            <Badge variant="mint" size="sm">Encrypted Video</Badge>
          </div>
          {videoUrl ? (
            <div className="max-w-2xl">
              <video controls className="w-full rounded-xl bg-black shadow-md max-h-[420px]" src={videoUrl}>
                Your browser does not support video playback.
              </video>
            </div>
          ) : (
            <p className="text-xs text-[#64756E] italic bg-[#FAFDFB] p-4 rounded-xl border border-[#DFE8E2]">
              {videoError || 'Preparing secure video stream...'}
            </p>
          )}
        </Card>
      )}

      {/* Tips / Feedback Section */}
      {session.tips && session.tips.length > 0 && (
        <Card variant="bordered" className="p-6 bg-[#FAFDFB]">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="w-4 h-4 text-[#176B52]" />
            <h2 className="text-sm font-bold text-[#172B26] uppercase tracking-wider">
              AI Movement Recommendations for Next Set
            </h2>
          </div>
          <ul className="space-y-2 text-xs sm:text-sm text-[#172B26]">
            {session.tips.map((t, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-[#23845D] font-bold mt-0.5">&bull;</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Detailed Reps Table */}
      <div>
        <h2 className="text-lg font-bold text-[#172B26] mb-3">Repetition-by-Repetition Evaluation</h2>
        <Card variant="bordered" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAFDFB] border-b border-[#DFE8E2]">
                <tr>
                  <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase">#</th>
                  <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase">AI Result</th>
                  <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase">Form Feedback</th>
                  <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase">Confidence</th>
                  <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase">Physiotherapist Assessment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE8E2]">
                {reps.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F2F8F5]/30 transition-colors">
                    <td className="px-4 py-3.5 font-bold text-[#172B26] text-xs">
                      #{r.rep_index}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <Badge variant={r.is_correct ? 'success' : 'error'} size="sm">
                        {r.is_correct ? '✓ Proper' : '⚠ Flagged'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#172B26] max-w-xs">
                      {r.feedback.length > 0
                        ? r.feedback.map((f) => f.message).join(' ')
                        : 'Rep completed in good form.'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#64756E] font-medium">
                      {pct(r.confidence)}
                    </td>
                    <td className="px-4 py-3.5">
                      <ReviewCell rep={r} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-4">
        <Link to={`/exercise/${session.exercise}/instructions`}>
          <Button variant="primary" size="md">
            Do Another Set &rarr;
          </Button>
        </Link>
        <Link to="/dashboard">
          <Button variant="outline" size="md">
            Return to Dashboard
          </Button>
        </Link>
      </div>
    </div>
  )
}
