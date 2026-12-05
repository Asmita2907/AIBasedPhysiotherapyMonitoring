import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useLocation, useParams, Link } from 'react-router-dom'
import { drawPose } from '../components/drawPose'
import {
  getExerciseDetector,
  getExerciseDefinition,
  computeExerciseSetupChecks,
  normalizeExerciseId,
} from '../exercise/registry'
import { bestSide, bestLegSide } from '../exercise/geometry'
import { summarizeSet } from '../exercise/summary'
import type { Landmark, RepFrame, RepResult, Side } from '../exercise/types'
import type { ExerciseDetector } from '../exercise/detector'
import { backend, type NewRep } from '../data'
import { getPoseLandmarker } from '../pose/poseLandmarker'
import { pct } from './format'
import { useVoiceFeedback } from '../hooks/useVoiceFeedback'
import { useVideoRecording } from '../hooks/useVideoRecording'
import { uploadVideo, generateVideoFileName, deleteVideo } from '../utils/supabaseStorage'
import {
  ArrowLeft,
  CheckCircle,
  AlertTriangle,
  Volume2,
  VolumeX,
  Video as VideoIcon,
  VideoOff,
  Play,
  Square,
  Check,
  X,
  Loader2,
} from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Badge from '../components/ui/Badge'

type Phase = 'setup' | 'active' | 'saving'
type Source = 'camera' | 'file'

const THRESHOLD_KEY = 'physio-confidence-threshold'
const REPLAY_FRAME_MS = 66

function loadThreshold() {
  const v = Number(localStorage.getItem(THRESHOLD_KEY))
  return v > 0 && v < 1 ? v : 0.6
}

/** Keeps ~15 frames per second for the physiotherapist's replay. */
function downsample(frames: RepFrame[]): RepFrame[] {
  const out: RepFrame[] = []
  let last = -Infinity
  frames.forEach((f, i) => {
    if (f.t - last >= REPLAY_FRAME_MS || i === frames.length - 1) {
      out.push(f)
      last = f.t
    }
  })
  return out
}

export default function ExercisePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const params = useParams<{ exerciseId?: string }>()

  const rawId = params.exerciseId || (location.state as { exerciseId?: string } | null)?.exerciseId || 'bicep_curl'
  const exerciseId = normalizeExerciseId(rawId)
  const exerciseDef = getExerciseDefinition(exerciseId)

  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // Get configuration from instructions page
  const stateConfig = location.state as { repCount?: number; side?: Side } | null
  const targetRepCount = stateConfig?.repCount || 10
  const initialSide = stateConfig?.side || 'right'

  const [phase, setPhase] = useState<Phase>('setup')
  const [source, setSource] = useState<Source>('camera')
  const [fileUrl, setFileUrl] = useState<string | null>(null)
  const [modelStatus, setModelStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [videoError, setVideoError] = useState('')
  const [sideChoice, setSideChoice] = useState<'auto' | Side>(initialSide)
  const [autoSide, setAutoSide] = useState<Side>(initialSide)
  const [checkLabels, setCheckLabels] = useState<{ key: string; label: string; ok: boolean }[]>([])
  const [isReady, setIsReady] = useState(false)
  const [readySince, setReadySince] = useState<number | null>(null)
  const [now, setNow] = useState(() => performance.now())
  const [threshold, setThreshold] = useState(loadThreshold)
  const [voice, setVoice] = useState(false)
  const [recordVideo, setRecordVideo] = useState(false)
  const [reps, setReps] = useState<RepResult[]>([])
  const [liveAngle, setLiveAngle] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [saveError, setSaveError] = useState('')

  const side: Side = sideChoice === 'auto' ? autoSide : sideChoice
  const phaseRef = useRef(phase)
  const sideRef = useRef(side)
  const analyzerRef = useRef<ExerciseDetector | null>(null)
  const repsRef = useRef<RepResult[]>([])
  const startedAtRef = useRef<Date>(new Date())
  const endSetRef = useRef<() => void>(() => {})
  const streamRef = useRef<MediaStream | null>(null)
  phaseRef.current = phase
  sideRef.current = side

  // Voice feedback hook
  const { speak } = useVoiceFeedback({ enabled: voice })

  // Video recording hook
  const {
    startRecording,
    stopRecording,
    isRecording,
    duration: recordingDuration,
  } = useVideoRecording({ enabled: recordVideo, maxDurationMs: 300000 })

  useEffect(() => {
    localStorage.setItem(THRESHOLD_KEY, String(threshold))
  }, [threshold])

  useEffect(() => {
    let cancelled = false
    getPoseLandmarker()
      .then(() => !cancelled && setModelStatus('ready'))
      .catch((err) => {
        console.error(err)
        if (!cancelled) setModelStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Video source: live camera or uploaded clip.
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    setVideoError('')
    if (source === 'file') {
      if (!fileUrl) return
      video.srcObject = null
      video.src = fileUrl
      video.loop = true
      video.muted = true
      video.play().catch(() => {})
      return
    }
    let stream: MediaStream | null = null
    let cancelled = false
    if (!navigator.mediaDevices?.getUserMedia) {
      setVideoError('Camera access requires a secure (HTTPS or localhost) connection and a supported web browser.')
      return
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        streamRef.current = s
        video.removeAttribute('src')
        video.srcObject = s
        video.play().catch(() => {})
      })
      .catch((err) => setVideoError(`Could not open camera: ${err.message}. Please check browser camera permissions or upload a video.`))
    return () => {
      cancelled = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [source, fileUrl])

  // Detection loop.
  useEffect(() => {
    if (modelStatus !== 'ready') return
    let raf = 0
    let lastVideoTime = -1
    let lastUiUpdate = 0
    let stopped = false

    const loop = async () => {
      const landmarker = await getPoseLandmarker()
      const tick = () => {
        if (stopped) return
        raf = requestAnimationFrame(tick)
        const video = videoRef.current
        const canvas = canvasRef.current
        if (!video || !canvas || video.readyState < 2 || video.paused || video.currentTime === lastVideoTime) return
        lastVideoTime = video.currentTime
        const t = performance.now()
        const result = landmarker.detectForVideo(video, t)
        const landmarks = (result.landmarks[0] as Landmark[] | undefined) ?? null

        if (canvas.width !== video.videoWidth) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
        }
        const ctx = canvas.getContext('2d')!
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        if (landmarks) drawPose(ctx, landmarks, { side: sideRef.current })

        if (phaseRef.current === 'setup') {
          if (t - lastUiUpdate > 150) {
            lastUiUpdate = t
            if (landmarks) {
              if (exerciseDef.category === 'lower_limb') {
                setAutoSide(bestLegSide(landmarks))
              } else {
                setAutoSide(bestSide(landmarks))
              }
            }
            const checks = computeExerciseSetupChecks(exerciseDef.id, landmarks, sideRef.current)
            setCheckLabels(checks.labels)
            setIsReady(checks.postureReady)
            setNow(t)
          }
          return
        }

        const analyzer = analyzerRef.current
        if (phaseRef.current !== 'active' || !analyzer) return
        const ts = source === 'file' ? video.currentTime * 1000 : t
        const update = analyzer.update(landmarks, ts)

        // Real-time exercise-specific guidance
        const dynamicNotice = analyzer.getCurrentNotice(update.state, update.primaryAngle)
        if (dynamicNotice) {
          setNotice(dynamicNotice)
        }

        if (update.rep) {
          const rep = update.rep
          repsRef.current = [...repsRef.current, rep]
          setReps(repsRef.current)
          const feedbackMsg = rep.feedback[0]?.message ?? ''
          const repStatus = rep.isCorrect ? '✓' : '⚠'
          setNotice(`${repStatus} Rep ${rep.index} completed! ${feedbackMsg}`)
          if (voice) {
            const voiceMsg = rep.isCorrect
              ? `Rep ${rep.index} complete. Great form!`
              : `Rep ${rep.index} complete. ${feedbackMsg}`
            speak(voiceMsg)
          }
        } else if (update.trackingLost) {
          setNotice('Position notice: Body landmarks lost — step fully into camera view')
        }

        if (t - lastUiUpdate > 100) {
          lastUiUpdate = t
          setLiveAngle(update.primaryAngle ?? update.elbowAngle)
        }
      }
      tick()
    }
    loop()
    return () => {
      stopped = true
      cancelAnimationFrame(raf)
    }
  }, [modelStatus, source, voice, speak, exerciseDef.id, exerciseDef.category])

  useEffect(() => {
    setReadySince((prev) => (isReady ? (prev ?? performance.now()) : null))
  }, [isReady])
  const stableReady = readySince !== null && now - readySince >= 1000

  const start = () => {
    const video = videoRef.current!
    analyzerRef.current = getExerciseDetector(exerciseDef.id, {
      side,
      aspect: video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 4 / 3,
      confidenceThreshold: threshold,
    })
    repsRef.current = []
    setReps([])
    setNotice('')
    setSaveError('')
    startedAtRef.current = new Date()
    if (source === 'file') {
      video.loop = false
      video.currentTime = 0
      video.play().catch(() => {})
    }

    if (recordVideo && source === 'camera' && streamRef.current) {
      startRecording(streamRef.current)
    }

    setPhase('active')
  }

  const save = useCallback(
    async (allReps: RepResult[], videoBlob: Blob | null = null) => {
      setPhase('saving')
      setSaveError('')
      const summary = summarizeSet(allReps)
      const newReps: NewRep[] = allReps.map((r) => ({
        rep_index: r.index,
        is_correct: r.isCorrect,
        confidence: r.confidence,
        needs_review: r.needsReview,
        feedback: r.feedback,
        metrics: r.metrics,
        frames: r.needsReview ? downsample(r.frames) : null,
      }))

      try {
        const session = await backend.saveSession(
          {
            exercise: exerciseDef.id,
            side: allReps[0]?.side ?? sideRef.current,
            confidence_threshold: threshold,
            started_at: startedAtRef.current.toISOString(),
            ended_at: new Date().toISOString(),
            total_reps: summary.totalReps,
            correct_reps: summary.correctReps,
            flagged_reps: summary.flaggedReps,
            avg_confidence: summary.avgConfidence,
            tips: summary.tips,
            video_storage_path: null,
          },
          newReps,
        )

        if (videoBlob && videoBlob.size > 0 && backend.mode === 'supabase') {
          let uploadedPath: string | null = null
          try {
            const fileName = generateVideoFileName(session.id, startedAtRef.current.getTime())
            uploadedPath = await uploadVideo(videoBlob, fileName, session.id)
            await backend.updateSessionVideoPath(session.id, uploadedPath)
          } catch (videoError) {
            console.error('Video upload/link failed; session and reps remain saved:', videoError)
            if (uploadedPath) {
              await deleteVideo(uploadedPath).catch((cleanupError) => {
                console.warn('Could not clean up unlinked video:', cleanupError)
              })
            }
          }
        }

        navigate(`/sessions/${session.id}?new=1`)
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : String(err))
        setPhase('active')
      }
    },
    [navigate, threshold, exerciseDef.id],
  )

  const endSet = async () => {
    if (phaseRef.current === 'saving') return

    const video = videoRef.current
    const analyzer = analyzerRef.current
    const ts = source === 'file' && video ? video.currentTime * 1000 : performance.now()
    const last = analyzer?.flush(ts)
    if (last) repsRef.current = [...repsRef.current, last]
    analyzerRef.current = null
    setReps(repsRef.current)

    let videoBlob: Blob | null = null
    if (recordVideo && source === 'camera') {
      videoBlob = await stopRecording()
    }

    if (source === 'file' && video) video.pause()
    if (!repsRef.current.length) {
      setPhase('setup')
      setNotice('No repetitions were completed, so no session was saved.')
      if (source === 'file' && video) {
        video.loop = true
        video.play().catch(() => {})
      }
      return
    }
    await save(repsRef.current, videoBlob)
  }

  endSetRef.current = endSet

  const lastRep = reps[reps.length - 1]
  const correctCount = reps.filter((r) => r.isCorrect).length
  const targetReached = reps.length >= targetRepCount

  useEffect(() => {
    if (targetReached && phase === 'active') {
      const timer = setTimeout(() => {
        endSetRef.current()
      }, 1000)
      return () => clearTimeout(timer)
    }
  }, [targetReached, phase])

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Exercise Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            className="p-2 text-[#64756E] hover:text-[#172B26] hover:bg-white rounded-lg border border-[#DFE8E2] transition-colors"
            title="Return to dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[#172B26]">{exerciseDef.name}</h1>
              <Badge variant="mint" size="sm">
                Target: {targetRepCount} Reps
              </Badge>
            </div>
            <p className="text-xs text-[#64756E]">
              {exerciseDef.targetMuscles.join(', ')} &middot; {exerciseDef.primaryAngleLabel} validation
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {modelStatus === 'loading' && (
            <Badge variant="warning" size="md" icon={<Loader2 className="w-3.5 h-3.5 animate-spin" />}>
              Initializing AI Model...
            </Badge>
          )}
          {modelStatus === 'ready' && (
            <Badge variant="success" size="md" icon={<Check className="w-3.5 h-3.5" />}>
              AI Tracking Active
            </Badge>
          )}
          {modelStatus === 'error' && (
            <Badge variant="error" size="md">
              AI Model Offline
            </Badge>
          )}
        </div>
      </div>

      {/* Main Grid: Stage (Camera/Video) + Control/Telemetry Panel */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Stage Container */}
        <div className="lg:col-span-8 flex flex-col">
          <div className="relative w-full aspect-[4/3] bg-[#0D1714] rounded-2xl overflow-hidden border border-[#DFE8E2] shadow-lg">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-contain ${source === 'camera' ? 'mirror' : ''}`}
              onEnded={() => phaseRef.current === 'active' && endSetRef.current()}
            />
            <canvas
              ref={canvasRef}
              className={`absolute inset-0 w-full h-full object-contain pointer-events-none ${
                source === 'camera' ? 'mirror' : ''
              }`}
            />

            {/* Stage Loading & Error Messages */}
            {modelStatus === 'loading' && (
              <div className="stage-message">
                <div className="flex flex-col items-center gap-3">
                  <Loader2 className="w-8 h-8 text-[#5BA48E] animate-spin" />
                  <p className="text-sm font-semibold text-white">Loading MediaPipe Pose Vision Model...</p>
                </div>
              </div>
            )}
            {modelStatus === 'error' && (
              <div className="stage-message">
                <div className="flex flex-col items-center gap-2 max-w-sm">
                  <AlertTriangle className="w-8 h-8 text-[#FF6B6B]" />
                  <p className="text-sm font-semibold text-white">Pose Estimation Model Unavailable</p>
                  <p className="text-xs text-[#DFE8E2]/70">
                    Check network connectivity and reload the browser tab.
                  </p>
                </div>
              </div>
            )}
            {source === 'file' && !fileUrl && (
              <div className="stage-message">
                <p className="text-sm font-medium text-white">Select a video file to begin analysis</p>
              </div>
            )}

            {/* Video Feed Error Message */}
            {videoError && (
              <div className="stage-message">
                <div className="flex flex-col items-center gap-2 max-w-md bg-[#0D1714]/95 p-6 rounded-xl border border-[#C44545]">
                  <AlertTriangle className="w-8 h-8 text-[#C44545]" />
                  <p className="text-sm font-bold text-white">Camera Access Notice</p>
                  <p className="text-xs text-[#DFE8E2]/80 leading-relaxed text-center">{videoError}</p>
                </div>
              </div>
            )}

            {/* Active HUD Telemetry */}
            {phase !== 'setup' && (
              <div className="hud">
                <div className="hud-count flex items-baseline">
                  <span className="text-3xl font-extrabold text-[#5BA48E]">{reps.length}</span>
                  <span className="text-sm font-semibold text-white/80">/{targetRepCount} reps</span>
                </div>
                <div className="hud-angle flex items-center gap-1.5">
                  <span className="text-xs text-white/70">{exerciseDef.primaryAngleLabel}:</span>
                  <span className="text-sm font-bold text-white">
                    {liveAngle === null
                      ? '--'
                      : exerciseDef.id === 'heel_raise'
                      ? `${Math.round(liveAngle * 100)}%`
                      : `${Math.round(liveAngle)}°`}
                  </span>
                </div>
                {isRecording && (
                  <div className="hud-recording">
                    <span className="recording-dot"></span>
                    <span>REC {Math.floor(recordingDuration / 1000)}s</span>
                  </div>
                )}
              </div>
            )}

            {/* Real-time Feedback Banner */}
            {phase !== 'setup' && (
              <div
                className={`feedback-banner ${lastRep?.isCorrect ? 'ok' : 'bad'}`}
                role="status"
              >
                {notice ? (
                  <span className="text-sm sm:text-base">{notice}</span>
                ) : lastRep ? (
                  <span className="text-sm sm:text-base">
                    <strong>Rep {lastRep.index}:</strong> {lastRep.feedback.map((f) => f.message).join(' ')}
                    {lastRep.needsReview && (
                      <span className="text-xs opacity-90 block sm:inline sm:ml-1">
                        (Flagged for physiotherapist review)
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-sm text-white/90">
                    Ready! Perform your first repetition in full range of motion.
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Controls Bar beneath Stage */}
          <div className="flex flex-wrap items-center justify-between gap-3 mt-4 p-4 bg-white rounded-xl border border-[#DFE8E2] shadow-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setVoice((v) => !v)}
                className={`p-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  voice
                    ? 'bg-[#F2F8F5] text-[#176B52] border-[#C3DFD5]'
                    : 'bg-white text-[#64756E] border-[#DFE8E2] hover:text-[#172B26]'
                }`}
                title="Toggle real-time voice feedback"
              >
                {voice ? <Volume2 className="w-4 h-4 text-[#176B52]" /> : <VolumeX className="w-4 h-4" />}
                <span>{voice ? 'Voice Guidance On' : 'Voice Muted'}</span>
              </button>

              {source === 'camera' && (
                <button
                  type="button"
                  disabled={phase === 'active'}
                  onClick={() => setRecordVideo((r) => !r)}
                  className={`p-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    recordVideo
                      ? 'bg-[#FDF2F2] text-[#C44545] border-[#C44545]/30'
                      : 'bg-white text-[#64756E] border-[#DFE8E2] hover:text-[#172B26]'
                  } disabled:opacity-50`}
                  title="Record video for supervising doctor"
                >
                  {recordVideo ? <VideoIcon className="w-4 h-4 text-[#C44545]" /> : <VideoOff className="w-4 h-4" />}
                  <span>{recordVideo ? 'Recording Enabled' : 'No Recording'}</span>
                </button>
              )}
            </div>

            {phase === 'active' && (
              <Button
                variant="destructive"
                size="sm"
                onClick={endSet}
                leftIcon={<Square className="w-3.5 h-3.5 fill-current" />}
              >
                Finish & Save Set
              </Button>
            )}
          </div>
        </div>

        {/* Side Control & Checklist Panel */}
        <div className="lg:col-span-4">
          <Card variant="bordered" className="p-6">
            {phase === 'setup' ? (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-[#172B26] mb-1">Camera & Posture Setup</h2>
                  <p className="text-xs text-[#64756E]">
                    Position your camera according to clinical guidelines:
                  </p>
                </div>

                <div className="p-3.5 bg-[#FAFDFB] rounded-xl border border-[#DFE8E2] text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#64756E]">Required View:</span>
                    <Badge variant="mint" size="sm">
                      {exerciseDef.cameraPlacement.recommendedView.toUpperCase()} VIEW
                    </Badge>
                  </div>
                  <p className="text-[#172B26] leading-relaxed">
                    {exerciseDef.cameraPlacement.guidance}
                  </p>
                  <p className="text-[#64756E]">
                    Ideal distance: <strong className="text-[#172B26]">{exerciseDef.cameraPlacement.distanceMeters}</strong>.
                  </p>
                </div>

                {/* Pre-exercise Checklist */}
                <div>
                  <span className="text-xs font-bold text-[#64756E] uppercase tracking-wider block mb-2">
                    Alignment Checklist
                  </span>
                  <ul className="space-y-2 text-xs">
                    {checkLabels.map((c) => (
                      <li
                        key={c.key}
                        className={`flex items-center gap-2.5 p-2 rounded-lg border transition-colors ${
                          c.ok
                            ? 'bg-[#EAF5EE] text-[#23845D] border-[#23845D]/20'
                            : 'bg-[#FAFDFB] text-[#64756E] border-[#DFE8E2]'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${
                            c.ok ? 'bg-[#23845D] text-white' : 'bg-[#DFE8E2] text-[#64756E]'
                          }`}
                        >
                          {c.ok ? <Check className="w-3 h-3 stroke-[3]" /> : <X className="w-3 h-3" />}
                        </span>
                        <span className="font-medium">{c.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Exercise Options */}
                <div className="space-y-3 pt-3 border-t border-[#DFE8E2]">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-[#172B26]">
                      {exerciseDef.unilateral ? 'Limb / Side to track' : 'Viewing profile'}
                    </label>
                    <select
                      value={sideChoice}
                      onChange={(e) => setSideChoice(e.target.value as 'auto' | Side)}
                      className="w-full text-xs p-2 bg-white border border-[#DFE8E2] rounded-lg focus:outline-none focus:border-[#176B52]"
                    >
                      <option value="auto">Auto-detect ({autoSide} side detected)</option>
                      <option value="left">Left side</option>
                      <option value="right">Right side</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-[#172B26]">Input Device</label>
                    <select
                      value={source}
                      onChange={(e) => setSource(e.target.value as Source)}
                      className="w-full text-xs p-2 bg-white border border-[#DFE8E2] rounded-lg focus:outline-none focus:border-[#176B52]"
                    >
                      <option value="camera">Live Camera (Recommended)</option>
                      <option value="file">Local Video Clip</option>
                    </select>
                  </div>

                  {source === 'file' && (
                    <input
                      type="file"
                      accept="video/*"
                      aria-label="Video file"
                      className="text-xs text-[#64756E] w-full"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) setFileUrl(URL.createObjectURL(f))
                      }}
                    />
                  )}

                  <div className="pt-2">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-[#172B26]">Doctor Review Threshold:</span>
                      <span className="font-bold text-[#176B52]">{pct(threshold)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={0.9}
                      step={0.05}
                      value={threshold}
                      onChange={(e) => setThreshold(Number(e.target.value))}
                      className="w-full"
                    />
                    <p className="text-[11px] text-[#64756E] mt-1">
                      Reps with confidence lower than {pct(threshold)} are flagged for clinician review.
                    </p>
                  </div>
                </div>

                <div className="pt-2 space-y-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    fullWidth
                    disabled={modelStatus !== 'ready' || !stableReady}
                    onClick={start}
                    leftIcon={<Play className="w-4 h-4 fill-current" />}
                  >
                    {stableReady ? 'Start Exercise Session' : 'Align into Camera View...'}
                  </Button>

                  <button
                    type="button"
                    disabled={modelStatus !== 'ready'}
                    onClick={start}
                    className="w-full text-center text-xs font-semibold text-[#176B52] hover:underline disabled:opacity-50"
                  >
                    Override & Start Session Anyway
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <h2 className="text-base font-bold text-[#172B26]">Session in Progress</h2>
                    <Badge variant="mint" size="sm">Tracking {side} side</Badge>
                  </div>
                  <p className="text-xs text-[#64756E]">
                    Maintain rhythmic, controlled movements through the target joint angle.
                  </p>
                </div>

                {/* Progress Mini Grid */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-[#F2F8F5] border border-[#C3DFD5]">
                    <span className="text-2xl font-extrabold text-[#176B52] block leading-tight">
                      {reps.length}
                    </span>
                    <span className="text-[10px] font-bold text-[#64756E] uppercase">Done</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FAFDFB] border border-[#DFE8E2]">
                    <span className="text-2xl font-extrabold text-[#172B26] block leading-tight">
                      {Math.max(0, targetRepCount - reps.length)}
                    </span>
                    <span className="text-[10px] font-bold text-[#64756E] uppercase">Left</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#EAF5EE] border border-[#23845D]/20">
                    <span className="text-2xl font-extrabold text-[#23845D] block leading-tight">
                      {correctCount}
                    </span>
                    <span className="text-[10px] font-bold text-[#23845D] uppercase">Correct</span>
                  </div>
                </div>

                {targetReached && (
                  <div className="p-3 bg-[#EAF5EE] border border-[#23845D]/30 rounded-xl text-xs text-[#23845D] font-bold flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    <span>Target repetitions achieved! Finalizing session...</span>
                  </div>
                )}

                {/* Live Repetition Feed */}
                <div>
                  <span className="text-xs font-bold text-[#64756E] uppercase tracking-wider block mb-2">
                    Completed Repetitions Log
                  </span>
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {reps.length === 0 ? (
                      <p className="text-xs text-[#64756E] italic py-2">
                        Perform your first rep to see live biomechanical evaluation.
                      </p>
                    ) : (
                      [...reps].reverse().map((r) => (
                        <div
                          key={r.index}
                          className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                            r.isCorrect
                              ? 'bg-[#EAF5EE] border-[#23845D]/20 text-[#23845D]'
                              : 'bg-[#FEF7ED] border-[#B7791F]/25 text-[#B7791F]'
                          }`}
                        >
                          <div>
                            <span className="font-bold mr-1.5">Rep #{r.index}:</span>
                            <span>{r.isCorrect ? 'Proper Form' : 'Flagged for Review'}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] opacity-80">{pct(r.confidence)}</span>
                            {r.needsReview && (
                              <Badge variant="warning" size="sm">Flagged</Badge>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {saveError && (
                  <div className="p-3 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl text-xs text-[#C44545]">
                    <p className="font-bold">Error saving session:</p>
                    <p>{saveError}</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => save(repsRef.current)}
                      className="mt-2"
                    >
                      Retry Saving
                    </Button>
                  </div>
                )}

                <div className="pt-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    fullWidth
                    disabled={phase === 'saving' || targetReached}
                    onClick={endSet}
                    loading={phase === 'saving'}
                  >
                    {phase === 'saving' ? 'Saving Exercise Records...' : targetReached ? 'Completing Set...' : 'End Set & Review'}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
