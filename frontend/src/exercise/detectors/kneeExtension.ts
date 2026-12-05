import { compactLandmarks, jointAngle, legVisibility, POSE } from '../geometry'
import { repConfidence, secondDifference } from '../bicepCurl'
import type { Feedback, Landmark, RepFrame, RepResult, Side } from '../types'
import type { AnalyzerOptions, ExerciseDetector, FrameUpdate } from '../detector'

export interface KneeExtensionRules {
  /** Knee angle (deg) for full terminal extension. */
  extendedAngle: number
  /** Knee angle (deg) representing seated return. */
  flexedAngle: number
  /** Movement starts when knee opens past this. */
  startAngle: number
  /** Minimum extension needed to count as a rep attempt. */
  minCountAngle: number
  /** Reps faster than this get a tempo tip. */
  minRepDurationMs: number
  /** Minimum landmark visibility. */
  minVisibility: number
  /** Settle duration at bottom. */
  settleMs: number
  /** Drop tracking if leg lost for this long. */
  lostTrackingMs: number
}

export const DEFAULT_KNEE_EXTENSION_RULES: KneeExtensionRules = {
  extendedAngle: 160,
  flexedAngle: 105,
  startAngle: 115,
  minCountAngle: 135,
  minRepDurationMs: 1200,
  minVisibility: 0.5,
  settleMs: 400,
  lostTrackingMs: 1500,
}

export type KneeState = 'ready' | 'extending' | 'returning'

interface ActiveRep {
  startedAt: number
  frames: RepFrame[]
  tracked: number
  total: number
  visibilitySum: number
  maxKnee: number
  minKneeAfter: number
  minKneeAfterAt: number
  kneeSeries: number[]
  lastTrackedAt: number
}

const round1 = (n: number) => Math.round(n * 10) / 10
const round3 = (n: number) => Math.round(n * 1000) / 1000

export class KneeExtensionAnalyzer implements ExerciseDetector {
  readonly exerciseId = 'knee_extension'
  readonly side: Side
  readonly rules: KneeExtensionRules
  confidenceThreshold: number
  private aspect: number
  private state: KneeState = 'ready'
  private rep: ActiveRep | null = null
  private repCount = 0

  constructor(options: AnalyzerOptions) {
    this.side = options.side
    this.aspect = options.aspect ?? 1
    this.rules = { ...DEFAULT_KNEE_EXTENSION_RULES, ...(options.rules as Partial<KneeExtensionRules>) }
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
    return 'Knee angle'
  }

  getSecondaryAngleName(): string | null {
    return null
  }

  getThresholds(): { value: number; label: string }[] {
    return [
      { value: this.rules.extendedAngle, label: `straight ${this.rules.extendedAngle}°` },
      { value: this.rules.flexedAngle, label: `seated ${this.rules.flexedAngle}°` },
    ]
  }

  getCurrentNotice(state: string, primaryAngle: number | null): string {
    if (primaryAngle === null) return ''
    const deg = Math.round(primaryAngle)
    if (state === 'ready') {
      return deg < 110
        ? `📍 Seated ready - kick foot out to extend knee (current: ${deg}°)`
        : `📍 Lower foot to 90° seated position to begin (current: ${deg}°)`
    }
    if (state === 'extending') {
      if (deg < 135) return `⬆️ Straightening knee... (current: ${deg}°)`
      if (deg < 155) return `⬆️ Almost full extension... (current: ${deg}°)`
      return `⬇️ Full kick! Now lower foot smoothly (current: ${deg}°)`
    }
    if (state === 'returning') {
      if (deg > 115) return `⬇️ Lowering foot... (current: ${deg}°)`
      return `✓ Foot lowered! Rep counting... (current: ${deg}°)`
    }
    return ''
  }

  update(landmarks: Landmark[] | null, timestamp: number): FrameUpdate {
    const idx = POSE[this.side]
    const visibility = landmarks ? legVisibility(landmarks, this.side) : 0
    const tracked = !!landmarks && visibility >= this.rules.minVisibility

    let kneeAngle: number | null = null

    if (landmarks && tracked) {
      kneeAngle = jointAngle(landmarks[idx.hip], landmarks[idx.knee], landmarks[idx.ankle], this.aspect)
    }

    const base: FrameUpdate = {
      elbowAngle: null,
      shoulderAngle: null,
      primaryAngle: kneeAngle,
      secondaryAngle: null,
      state: this.state,
      tracked,
    }

    if (this.rep) {
      this.rep.total += 1
      this.rep.frames.push({
        t: Math.round(timestamp - this.rep.startedAt),
        elbowAngle: null,
        shoulderAngle: null,
        primaryAngle: kneeAngle === null ? null : round1(kneeAngle),
        secondaryAngle: null,
        landmarks: landmarks ? compactLandmarks(landmarks) : null,
      })
    }

    if (kneeAngle === null) {
      if (this.rep && timestamp - this.rep.lastTrackedAt > this.rules.lostTrackingMs) {
        this.rep = null
        this.state = 'ready'
        return { ...base, state: this.state, trackingLost: true }
      }
      return { ...base, state: this.state }
    }

    const r = this.rules

    if (this.state === 'ready') {
      if (kneeAngle > r.startAngle) {
        this.startRep(timestamp, landmarks!, kneeAngle, visibility)
        this.state = 'extending'
      }
      return { ...base, state: this.state }
    }

    const rep = this.rep!
    this.trackFrame(rep, timestamp, kneeAngle, visibility)

    if (this.state === 'extending') {
      if (kneeAngle <= rep.maxKnee - 10 && kneeAngle <= r.startAngle + 15) {
        this.state = 'returning'
        rep.minKneeAfter = kneeAngle
        rep.minKneeAfterAt = timestamp
      }
      return { ...base, state: this.state }
    }

    // returning
    if (kneeAngle < rep.minKneeAfter) {
      rep.minKneeAfter = kneeAngle
      rep.minKneeAfterAt = timestamp
    }

    const extendingAgain = kneeAngle > rep.minKneeAfter + 10
    const settled = timestamp - rep.minKneeAfterAt >= r.settleMs && kneeAngle <= r.flexedAngle + 10
    const restarted = kneeAngle > r.startAngle

    if (!extendingAgain && !settled && !restarted) {
      return { ...base, state: this.state }
    }

    const result = this.finishRep(timestamp)
    this.state = 'ready'
    if (restarted) {
      this.startRep(timestamp, landmarks!, kneeAngle, visibility)
      this.state = 'extending'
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

  private startRep(t: number, landmarks: Landmark[], knee: number, visibility: number) {
    this.rep = {
      startedAt: t,
      frames: [
        {
          t: 0,
          elbowAngle: null,
          shoulderAngle: null,
          primaryAngle: round1(knee),
          secondaryAngle: null,
          landmarks: compactLandmarks(landmarks),
        },
      ],
      tracked: 0,
      total: 1,
      visibilitySum: 0,
      maxKnee: knee,
      minKneeAfter: knee,
      minKneeAfterAt: t,
      kneeSeries: [],
      lastTrackedAt: t,
    }
    this.trackFrame(this.rep, t, knee, visibility)
  }

  private trackFrame(rep: ActiveRep, t: number, knee: number, visibility: number) {
    rep.tracked += 1
    rep.visibilitySum += visibility
    rep.lastTrackedAt = t
    rep.maxKnee = Math.max(rep.maxKnee, knee)
    rep.kneeSeries.push(knee)
  }

  private finishRep(t: number): RepResult | null {
    const rep = this.rep
    this.rep = null
    if (!rep) return null
    const r = this.rules
    if (rep.maxKnee < r.minCountAngle) return null

    const durationMs = t - rep.startedAt
    const feedback: Feedback[] = []
    const margins: number[] = []

    const extended = rep.maxKnee >= r.extendedAngle
    margins.push(Math.abs(rep.maxKnee - r.extendedAngle))
    if (!extended) {
      feedback.push({
        code: 'extend_further',
        severity: 'error',
        message: 'Straighten your knee more completely at the top of the kick.',
      })
    }

    const flexed = rep.minKneeAfter <= r.flexedAngle
    margins.push(Math.abs(rep.minKneeAfter - r.flexedAngle))
    if (!flexed) {
      feedback.push({
        code: 'bend_knee_return',
        severity: 'error',
        message: 'Lower your foot all the way back down to the 90-degree position.',
      })
    }

    if (durationMs < r.minRepDurationMs) {
      feedback.push({
        code: 'too_fast',
        severity: 'tip',
        message: 'Slow down - hold briefly at the top and lower gently.',
      })
    }

    const isCorrect = extended && flexed
    if (isCorrect) {
      feedback.unshift({ code: 'good_rep', severity: 'success', message: 'Good rep!' })
    }

    const visibility = rep.tracked ? rep.visibilitySum / rep.tracked : 0
    const trackedFraction = rep.total ? rep.tracked / rep.total : 0
    const jitter = secondDifference(rep.kneeSeries)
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
        primaryMinAngle: round1(rep.minKneeAfter),
        primaryMaxAngle: round1(rep.maxKnee),
        exerciseId: 'knee_extension',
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
