import { compactLandmarks, footVisibility, jointAngle, POSE } from '../geometry'
import { repConfidence, secondDifference } from '../bicepCurl'
import type { Feedback, Landmark, RepFrame, RepResult, Side } from '../types'
import type { AnalyzerOptions, ExerciseDetector, FrameUpdate } from '../detector'

export interface HeelRaiseRules {
  /** Peak lift ratio (vertical displacement / foot length). */
  targetLiftRatio: number
  /** Ground contact ratio at resting floor position. */
  floorLiftRatio: number
  /** Start threshold ratio. */
  startRatio: number
  /** Minimum lift needed to count as a rep attempt. */
  minCountRatio: number
  /** Minimum knee extension angle to ensure straight knees. */
  minKneeAngle: number
  /** Reps faster than this get a tempo tip. */
  minRepDurationMs: number
  /** Minimum landmark visibility. */
  minVisibility: number
  /** Settle duration on floor. */
  settleMs: number
  /** Drop tracking if feet lost for this long. */
  lostTrackingMs: number
}

export const DEFAULT_HEEL_RAISE_RULES: HeelRaiseRules = {
  targetLiftRatio: 0.25,
  floorLiftRatio: 0.08,
  startRatio: 0.14,
  minCountRatio: 0.18,
  minKneeAngle: 150,
  minRepDurationMs: 1000,
  minVisibility: 0.45,
  settleMs: 400,
  lostTrackingMs: 1500,
}

export type HeelRaiseState = 'ready' | 'raising' | 'lowering'

interface ActiveRep {
  startedAt: number
  frames: RepFrame[]
  tracked: number
  total: number
  visibilitySum: number
  maxLift: number
  minLiftAfter: number
  minLiftAfterAt: number
  minKnee: number
  liftSeries: number[]
  lastTrackedAt: number
}

const round2 = (n: number) => Math.round(n * 100) / 100
const round1 = (n: number) => Math.round(n * 10) / 10
const round3 = (n: number) => Math.round(n * 1000) / 1000

export class HeelRaiseAnalyzer implements ExerciseDetector {
  readonly exerciseId = 'heel_raise'
  readonly side: Side
  readonly rules: HeelRaiseRules
  confidenceThreshold: number
  private aspect: number
  private state: HeelRaiseState = 'ready'
  private rep: ActiveRep | null = null
  private repCount = 0

  constructor(options: AnalyzerOptions) {
    this.side = options.side
    this.aspect = options.aspect ?? 1
    this.rules = { ...DEFAULT_HEEL_RAISE_RULES, ...(options.rules as Partial<HeelRaiseRules>) }
    this.confidenceThreshold = options.confidenceThreshold ?? 0.6
  }

  get reps(): number {
    return this.repCount
  }

  setAspect(aspect: number) {
    this.aspect = aspect
  }

  reset() {
    this.state = 'ready'
    this.rep = null
    this.repCount = 0
  }

  getPrimaryAngleName(): string {
    return 'Heel lift ratio'
  }

  getSecondaryAngleName(): string | null {
    return 'Knee angle'
  }

  getThresholds(): { value: number; label: string }[] {
    return [
      { value: Math.round(this.rules.targetLiftRatio * 100), label: `target ${Math.round(this.rules.targetLiftRatio * 100)}%` },
      { value: Math.round(this.rules.floorLiftRatio * 100), label: `floor ${Math.round(this.rules.floorLiftRatio * 100)}%` },
    ]
  }

  getCurrentNotice(state: string, primaryAngle: number | null): string {
    if (primaryAngle === null) return ''
    const pctVal = Math.round(primaryAngle * 100)
    if (state === 'ready') {
      return pctVal < 12
        ? `📍 Standing flat on floor - push up onto toes to start (lift: ${pctVal}%)`
        : `📍 Lower heels flat to floor to begin (lift: ${pctVal}%)`
    }
    if (state === 'raising') {
      if (pctVal < 20) return `⬆️ Pushing up onto toes... (lift: ${pctVal}%)`
      return `⬇️ Peak lift reached! Now lower heels slowly (lift: ${pctVal}%)`
    }
    if (state === 'lowering') {
      if (pctVal > 12) return `⬇️ Lowering heels... (lift: ${pctVal}%)`
      return `✓ Heels flat on floor! Rep counting... (lift: ${pctVal}%)`
    }
    return ''
  }

  update(landmarks: Landmark[] | null, timestamp: number): FrameUpdate {
    const idx = POSE[this.side]
    const visibility = landmarks ? footVisibility(landmarks, this.side) : 0
    const tracked = !!landmarks && visibility >= this.rules.minVisibility

    let liftRatio: number | null = null
    let kneeAngle: number | null = null

    if (landmarks && tracked) {
      const heel = landmarks[idx.heel]
      const toe = landmarks[idx.footIndex]
      const knee = landmarks[idx.knee]
      const hip = landmarks[idx.hip]
      const ankle = landmarks[idx.ankle]

      if (heel && toe) {
        const footLen = Math.max(0.05, Math.hypot((toe.x - heel.x) * this.aspect, toe.y - heel.y))
        // toe.y is lower (greater y) when heel lifts upward (lower y)
        const verticalDelta = toe.y - heel.y
        liftRatio = Math.max(0, verticalDelta / footLen)
      }

      if (hip && knee && ankle) {
        kneeAngle = jointAngle(hip, knee, ankle, this.aspect)
      }
    }

    const base: FrameUpdate = {
      elbowAngle: null,
      shoulderAngle: null,
      primaryAngle: liftRatio === null ? null : round2(liftRatio),
      secondaryAngle: kneeAngle,
      state: this.state,
      tracked,
    }

    if (this.rep) {
      this.rep.total += 1
      this.rep.frames.push({
        t: Math.round(timestamp - this.rep.startedAt),
        elbowAngle: null,
        shoulderAngle: null,
        primaryAngle: liftRatio === null ? null : round2(liftRatio),
        secondaryAngle: kneeAngle === null ? null : round1(kneeAngle),
        landmarks: landmarks ? compactLandmarks(landmarks) : null,
      })
    }

    if (liftRatio === null) {
      if (this.rep && timestamp - this.rep.lastTrackedAt > this.rules.lostTrackingMs) {
        this.rep = null
        this.state = 'ready'
        return { ...base, state: this.state, trackingLost: true }
      }
      return { ...base, state: this.state }
    }

    const r = this.rules

    if (this.state === 'ready') {
      if (liftRatio > r.startRatio) {
        this.startRep(timestamp, landmarks!, liftRatio, kneeAngle, visibility)
        this.state = 'raising'
      }
      return { ...base, state: this.state }
    }

    const rep = this.rep!
    this.trackFrame(rep, timestamp, liftRatio, kneeAngle, visibility)

    if (this.state === 'raising') {
      if (liftRatio <= rep.maxLift - 0.05 && liftRatio <= r.startRatio + 0.05) {
        this.state = 'lowering'
        rep.minLiftAfter = liftRatio
        rep.minLiftAfterAt = timestamp
      }
      return { ...base, state: this.state }
    }

    // lowering
    if (liftRatio < rep.minLiftAfter) {
      rep.minLiftAfter = liftRatio
      rep.minLiftAfterAt = timestamp
    }

    const raisingAgain = liftRatio > rep.minLiftAfter + 0.05
    const settled = timestamp - rep.minLiftAfterAt >= r.settleMs && liftRatio <= r.floorLiftRatio + 0.04
    const restarted = liftRatio > r.startRatio

    if (!raisingAgain && !settled && !restarted) {
      return { ...base, state: this.state }
    }

    const result = this.finishRep(timestamp)
    this.state = 'ready'
    if (restarted) {
      this.startRep(timestamp, landmarks!, liftRatio, kneeAngle, visibility)
      this.state = 'raising'
    }
    return { ...base, state: this.state, rep: result ?? undefined }
  }

  flush(timestamp: number): RepResult | null {
    if (this.state !== 'lowering' || !this.rep) {
      this.rep = null
      this.state = 'ready'
      return null
    }
    const result = this.finishRep(timestamp)
    this.state = 'ready'
    return result
  }

  private startRep(
    t: number,
    landmarks: Landmark[],
    liftRatio: number,
    knee: number | null,
    visibility: number,
  ) {
    this.rep = {
      startedAt: t,
      frames: [
        {
          t: 0,
          elbowAngle: null,
          shoulderAngle: null,
          primaryAngle: round2(liftRatio),
          secondaryAngle: knee === null ? null : round1(knee),
          landmarks: compactLandmarks(landmarks),
        },
      ],
      tracked: 0,
      total: 1,
      visibilitySum: 0,
      maxLift: liftRatio,
      minLiftAfter: liftRatio,
      minLiftAfterAt: t,
      minKnee: knee ?? 180,
      liftSeries: [],
      lastTrackedAt: t,
    }
    this.trackFrame(this.rep, t, liftRatio, knee, visibility)
  }

  private trackFrame(
    rep: ActiveRep,
    t: number,
    liftRatio: number,
    knee: number | null,
    visibility: number,
  ) {
    rep.tracked += 1
    rep.visibilitySum += visibility
    rep.lastTrackedAt = t
    rep.maxLift = Math.max(rep.maxLift, liftRatio)
    rep.liftSeries.push(liftRatio)
    if (knee !== null) rep.minKnee = Math.min(rep.minKnee, knee)
  }

  private finishRep(t: number): RepResult | null {
    const rep = this.rep
    this.rep = null
    if (!rep) return null
    const r = this.rules
    if (rep.maxLift < r.minCountRatio) return null

    const durationMs = t - rep.startedAt
    const feedback: Feedback[] = []
    const margins: number[] = []

    const lifted = rep.maxLift >= r.targetLiftRatio
    margins.push(Math.abs((rep.maxLift - r.targetLiftRatio) * 100))
    if (!lifted) {
      feedback.push({
        code: 'lift_higher',
        severity: 'error',
        message: 'Push higher onto the balls of your feet for full calf contraction.',
      })
    }

    const lowered = rep.minLiftAfter <= r.floorLiftRatio
    margins.push(Math.abs((rep.minLiftAfter - r.floorLiftRatio) * 100))
    if (!lowered) {
      feedback.push({
        code: 'lower_heels',
        severity: 'error',
        message: 'Lower your heels completely to the floor between reps.',
      })
    }

    const kneeStraight = rep.minKnee >= r.minKneeAngle
    if (!kneeStraight) {
      feedback.push({
        code: 'keep_knees_straight',
        severity: 'error',
        message: 'Keep your knees straight - lift through your calves.',
      })
    }

    if (durationMs < r.minRepDurationMs) {
      feedback.push({
        code: 'too_fast',
        severity: 'tip',
        message: 'Slow down - lift smoothly and lower with control.',
      })
    }

    const isCorrect = lifted && lowered && kneeStraight
    if (isCorrect) {
      feedback.unshift({ code: 'good_rep', severity: 'success', message: 'Good rep!' })
    }

    const visibility = rep.tracked ? rep.visibilitySum / rep.tracked : 0
    const trackedFraction = rep.total ? rep.tracked / rep.total : 0
    const jitter = secondDifference(rep.liftSeries) * 100
    const confidence = repConfidence({ visibility, trackedFraction, jitter, margin: Math.min(...margins) })

    this.repCount += 1
    return {
      index: this.repCount,
      side: this.side,
      startedAt: rep.startedAt,
      endedAt: t,
      isCorrect,
      confidence,
      needsReview: confidence < this.confidenceThreshold,
      feedback,
      metrics: {
        minElbowAngle: 0,
        maxElbowAngle: 0,
        maxShoulderAngle: null,
        primaryMinAngle: round2(rep.minLiftAfter),
        primaryMaxAngle: round2(rep.maxLift),
        secondaryMinAngle: round1(rep.minKnee),
        exerciseId: 'heel_raise',
        durationMs: Math.round(durationMs),
        visibility: round3(visibility),
        trackedFraction: round3(trackedFraction),
        jitter: round1(jitter),
        aspect: round3(this.aspect),
      },
      frames: rep.frames,
    }
  }
}
