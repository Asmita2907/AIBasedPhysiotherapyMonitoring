import { bodyVisibility, compactLandmarks, jointAngle, POSE } from '../geometry'
import { repConfidence, secondDifference } from '../bicepCurl'
import type { Feedback, Landmark, RepFrame, RepResult, Side } from '../types'
import type { AnalyzerOptions, ExerciseDetector, FrameUpdate } from '../detector'

export interface StraightLegRaiseRules {
  /** Target hip angle (deg) representing ~45° leg elevation from floor. */
  targetHipAngle: number
  /** Hip angle (deg) representing leg flat on floor. */
  loweredHipAngle: number
  /** Movement starts when hip angle drops below this. */
  startAngle: number
  /** Minimum lift needed to count as a rep attempt. */
  minCountAngle: number
  /** Minimum knee extension to ensure knee stays locked. */
  minKneeAngle: number
  /** Reps faster than this get a tempo tip. */
  minRepDurationMs: number
  /** Minimum landmark visibility. */
  minVisibility: number
  /** Settle duration at bottom. */
  settleMs: number
  /** Drop tracking if leg lost for this long. */
  lostTrackingMs: number
}

export const DEFAULT_SLR_RULES: StraightLegRaiseRules = {
  targetHipAngle: 135,
  loweredHipAngle: 165,
  startAngle: 160,
  minCountAngle: 148,
  minKneeAngle: 155,
  minRepDurationMs: 1200,
  minVisibility: 0.5,
  settleMs: 400,
  lostTrackingMs: 1500,
}

export type SLRState = 'ready' | 'lifting' | 'returning'

interface ActiveRep {
  startedAt: number
  frames: RepFrame[]
  tracked: number
  total: number
  visibilitySum: number
  minHip: number
  maxHipAfter: number
  maxHipAfterAt: number
  minKnee: number
  hipSeries: number[]
  lastTrackedAt: number
}

const round1 = (n: number) => Math.round(n * 10) / 10
const round3 = (n: number) => Math.round(n * 1000) / 1000

export class StraightLegRaiseAnalyzer implements ExerciseDetector {
  readonly exerciseId = 'straight_leg_raise'
  readonly side: Side
  readonly rules: StraightLegRaiseRules
  confidenceThreshold: number
  private aspect: number
  private state: SLRState = 'ready'
  private rep: ActiveRep | null = null
  private repCount = 0

  constructor(options: AnalyzerOptions) {
    this.side = options.side
    this.aspect = options.aspect ?? 1
    this.rules = { ...DEFAULT_SLR_RULES, ...(options.rules as Partial<StraightLegRaiseRules>) }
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
    return 'Hip lift angle'
  }

  getSecondaryAngleName(): string | null {
    return 'Knee angle'
  }

  getThresholds(): { value: number; label: string }[] {
    return [
      { value: this.rules.targetHipAngle, label: `lift target ${this.rules.targetHipAngle}°` },
      { value: this.rules.loweredHipAngle, label: `flat ${this.rules.loweredHipAngle}°` },
      { value: this.rules.minKneeAngle, label: `knee locked ${this.rules.minKneeAngle}°` },
    ]
  }

  getCurrentNotice(state: string, primaryAngle: number | null): string {
    if (primaryAngle === null) return ''
    const deg = Math.round(primaryAngle)
    if (state === 'ready') {
      return deg > 162
        ? `📍 Leg flat - lift straight leg to start (current: ${deg}°)`
        : `📍 Lower leg flat to surface to begin (current: ${deg}°)`
    }
    if (state === 'lifting') {
      if (deg > 145) return `⬆️ Lifting leg upward... (current: ${deg}°)`
      if (deg > 136) return `⬆️ Reaching 45 degrees... (current: ${deg}°)`
      return `⬇️ Target height reached! Now lower with control (current: ${deg}°)`
    }
    if (state === 'returning') {
      if (deg < 160) return `⬇️ Lowering leg... (current: ${deg}°)`
      return `✓ Leg lowered flat! Rep counting... (current: ${deg}°)`
    }
    return ''
  }

  update(landmarks: Landmark[] | null, timestamp: number): FrameUpdate {
    const idx = POSE[this.side]
    const visibility = landmarks ? bodyVisibility(landmarks, this.side) : 0
    const tracked = !!landmarks && visibility >= this.rules.minVisibility

    let hipAngle: number | null = null
    let kneeAngle: number | null = null

    if (landmarks && tracked) {
      hipAngle = jointAngle(landmarks[idx.shoulder], landmarks[idx.hip], landmarks[idx.knee], this.aspect)
      kneeAngle = jointAngle(landmarks[idx.hip], landmarks[idx.knee], landmarks[idx.ankle], this.aspect)
    }

    const base: FrameUpdate = {
      elbowAngle: null,
      shoulderAngle: null,
      primaryAngle: hipAngle,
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
        primaryAngle: hipAngle === null ? null : round1(hipAngle),
        secondaryAngle: kneeAngle === null ? null : round1(kneeAngle),
        landmarks: landmarks ? compactLandmarks(landmarks) : null,
      })
    }

    if (hipAngle === null) {
      if (this.rep && timestamp - this.rep.lastTrackedAt > this.rules.lostTrackingMs) {
        this.rep = null
        this.state = 'ready'
        return { ...base, state: this.state, trackingLost: true }
      }
      return { ...base, state: this.state }
    }

    const r = this.rules

    if (this.state === 'ready') {
      if (hipAngle < r.startAngle) {
        this.startRep(timestamp, landmarks!, hipAngle, kneeAngle, visibility)
        this.state = 'lifting'
      }
      return { ...base, state: this.state }
    }

    const rep = this.rep!
    this.trackFrame(rep, timestamp, hipAngle, kneeAngle, visibility)

    if (this.state === 'lifting') {
      if (hipAngle >= rep.minHip + 10 && hipAngle >= r.startAngle - 15) {
        this.state = 'returning'
        rep.maxHipAfter = hipAngle
        rep.maxHipAfterAt = timestamp
      }
      return { ...base, state: this.state }
    }

    // returning
    if (hipAngle > rep.maxHipAfter) {
      rep.maxHipAfter = hipAngle
      rep.maxHipAfterAt = timestamp
    }

    const liftingAgain = hipAngle < rep.maxHipAfter - 10
    const settled = timestamp - rep.maxHipAfterAt >= r.settleMs && hipAngle >= r.loweredHipAngle - 10
    const restarted = hipAngle < r.startAngle

    if (!liftingAgain && !settled && !restarted) {
      return { ...base, state: this.state }
    }

    const result = this.finishRep(timestamp)
    this.state = 'ready'
    if (restarted) {
      this.startRep(timestamp, landmarks!, hipAngle, kneeAngle, visibility)
      this.state = 'lifting'
    }
    return { ...base, state: this.state, rep: result ?? undefined }
  }

  flush(timestamp: number): RepResult | null {
    if (this.state !== 'returning' || !this.rep) {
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
    hip: number,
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
          primaryAngle: round1(hip),
          secondaryAngle: knee === null ? null : round1(knee),
          landmarks: compactLandmarks(landmarks),
        },
      ],
      tracked: 0,
      total: 1,
      visibilitySum: 0,
      minHip: hip,
      maxHipAfter: hip,
      maxHipAfterAt: t,
      minKnee: knee ?? 180,
      hipSeries: [],
      lastTrackedAt: t,
    }
    this.trackFrame(this.rep, t, hip, knee, visibility)
  }

  private trackFrame(
    rep: ActiveRep,
    t: number,
    hip: number,
    knee: number | null,
    visibility: number,
  ) {
    rep.tracked += 1
    rep.visibilitySum += visibility
    rep.lastTrackedAt = t
    rep.minHip = Math.min(rep.minHip, hip)
    rep.hipSeries.push(hip)
    if (knee !== null) rep.minKnee = Math.min(rep.minKnee, knee)
  }

  private finishRep(t: number): RepResult | null {
    const rep = this.rep
    this.rep = null
    if (!rep) return null
    const r = this.rules
    if (rep.minHip > r.minCountAngle) return null

    const durationMs = t - rep.startedAt
    const feedback: Feedback[] = []
    const margins: number[] = []

    const lifted = rep.minHip <= r.targetHipAngle
    margins.push(Math.abs(rep.minHip - r.targetHipAngle))
    if (!lifted) {
      feedback.push({
        code: 'lift_higher',
        severity: 'error',
        message: 'Lift your leg higher, aiming for approximately 45 degrees off the floor.',
      })
    }

    const lowered = rep.maxHipAfter >= r.loweredHipAngle
    margins.push(Math.abs(rep.maxHipAfter - r.loweredHipAngle))
    if (!lowered) {
      feedback.push({
        code: 'lower_completely',
        severity: 'error',
        message: 'Lower your leg all the way back down to the floor between reps.',
      })
    }

    const kneeStraight = rep.minKnee >= r.minKneeAngle
    margins.push(Math.abs(rep.minKnee - r.minKneeAngle))
    if (!kneeStraight) {
      feedback.push({
        code: 'keep_knee_straight',
        severity: 'error',
        message: 'Keep your knee completely straight throughout the raise.',
      })
    }

    if (durationMs < r.minRepDurationMs) {
      feedback.push({
        code: 'too_fast',
        severity: 'tip',
        message: 'Slow down - maintain control when lifting and lowering.',
      })
    }

    const isCorrect = lifted && lowered && kneeStraight
    if (isCorrect) {
      feedback.unshift({ code: 'good_rep', severity: 'success', message: 'Good rep!' })
    }

    const visibility = rep.tracked ? rep.visibilitySum / rep.tracked : 0
    const trackedFraction = rep.total ? rep.tracked / rep.total : 0
    const jitter = secondDifference(rep.hipSeries)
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
        primaryMinAngle: round1(rep.minHip),
        primaryMaxAngle: round1(rep.maxHipAfter),
        secondaryMinAngle: round1(rep.minKnee),
        exerciseId: 'straight_leg_raise',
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
