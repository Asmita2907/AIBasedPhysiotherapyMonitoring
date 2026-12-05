import { bodyVisibility, compactLandmarks, jointAngle, POSE } from '../geometry'
import { repConfidence, secondDifference } from '../bicepCurl'
import type { Feedback, Landmark, RepFrame, RepResult, Side } from '../types'
import type { AnalyzerOptions, ExerciseDetector, FrameUpdate } from '../detector'

export interface SitToStandRules {
  /** Knee angle (deg) representing full standing extension. */
  standKneeAngle: number
  /** Hip angle (deg) representing full standing extension. */
  standHipAngle: number
  /** Knee and hip angle (deg) representing seated position. */
  sitAngle: number
  /** Movement starts when knee angle increases past this. */
  startAngle: number
  /** Minimum knee extension to count as an attempt. */
  minCountAngle: number
  /** Reps faster than this get a tempo tip. */
  minRepDurationMs: number
  /** Minimum landmark visibility. */
  minVisibility: number
  /** Settle duration in seated position. */
  settleMs: number
  /** Drop tracking if body lost for this long. */
  lostTrackingMs: number
}

export const DEFAULT_SIT_TO_STAND_RULES: SitToStandRules = {
  standKneeAngle: 160,
  standHipAngle: 160,
  sitAngle: 105,
  startAngle: 115,
  minCountAngle: 135,
  minRepDurationMs: 1500,
  minVisibility: 0.5,
  settleMs: 450,
  lostTrackingMs: 1500,
}

export type SitToStandState = 'ready' | 'standing_up' | 'sitting_down'

interface ActiveRep {
  startedAt: number
  frames: RepFrame[]
  tracked: number
  total: number
  visibilitySum: number
  maxKnee: number
  maxHip: number
  minKneeAfter: number
  minKneeAfterAt: number
  kneeSeries: number[]
  lastTrackedAt: number
}

const round1 = (n: number) => Math.round(n * 10) / 10
const round3 = (n: number) => Math.round(n * 1000) / 1000

export class SitToStandAnalyzer implements ExerciseDetector {
  readonly exerciseId = 'sit_to_stand'
  readonly side: Side
  readonly rules: SitToStandRules
  confidenceThreshold: number
  private aspect: number
  private state: SitToStandState = 'ready'
  private rep: ActiveRep | null = null
  private repCount = 0

  constructor(options: AnalyzerOptions) {
    this.side = options.side
    this.aspect = options.aspect ?? 1
    this.rules = { ...DEFAULT_SIT_TO_STAND_RULES, ...(options.rules as Partial<SitToStandRules>) }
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
    return 'Hip angle'
  }

  getThresholds(): { value: number; label: string }[] {
    return [
      { value: this.rules.standKneeAngle, label: `standing ${this.rules.standKneeAngle}°` },
      { value: this.rules.sitAngle, label: `seated ${this.rules.sitAngle}°` },
    ]
  }

  getCurrentNotice(state: string, primaryAngle: number | null): string {
    if (primaryAngle === null) return ''
    const deg = Math.round(primaryAngle)
    if (state === 'ready') {
      return deg < 110
        ? `📍 Seated in chair - push through heels to stand (current: ${deg}°)`
        : `📍 Sit fully down in chair to begin (current: ${deg}°)`
    }
    if (state === 'standing_up') {
      if (deg < 135) return `⬆️ Standing up... (current: ${deg}°)`
      if (deg < 155) return `⬆️ Reaching full standing height... (current: ${deg}°)`
      return `⬇️ Fully standing! Now lower back into chair (current: ${deg}°)`
    }
    if (state === 'sitting_down') {
      if (deg > 115) return `⬇️ Lowering to seat... (current: ${deg}°)`
      return `✓ Seated! Rep counting... (current: ${deg}°)`
    }
    return ''
  }

  update(landmarks: Landmark[] | null, timestamp: number): FrameUpdate {
    const idx = POSE[this.side]
    const visibility = landmarks ? bodyVisibility(landmarks, this.side) : 0
    const tracked = !!landmarks && visibility >= this.rules.minVisibility

    let kneeAngle: number | null = null
    let hipAngle: number | null = null

    if (landmarks && tracked) {
      kneeAngle = jointAngle(landmarks[idx.hip], landmarks[idx.knee], landmarks[idx.ankle], this.aspect)
      hipAngle = jointAngle(landmarks[idx.shoulder], landmarks[idx.hip], landmarks[idx.knee], this.aspect)
    }

    const base: FrameUpdate = {
      elbowAngle: null,
      shoulderAngle: null,
      primaryAngle: kneeAngle,
      secondaryAngle: hipAngle,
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
        secondaryAngle: hipAngle === null ? null : round1(hipAngle),
        landmarks: landmarks ? compactLandmarks(landmarks) : null,
      })
    }

    if (kneeAngle === null || hipAngle === null) {
      if (this.rep && timestamp - this.rep.lastTrackedAt > this.rules.lostTrackingMs) {
        this.rep = null
        this.state = 'ready'
        return { ...base, state: this.state, trackingLost: true }
      }
      return { ...base, state: this.state }
    }

    const r = this.rules

    if (this.state === 'ready') {
      if (kneeAngle > r.startAngle && hipAngle > r.startAngle) {
        this.startRep(timestamp, landmarks!, kneeAngle, hipAngle, visibility)
        this.state = 'standing_up'
      }
      return { ...base, state: this.state }
    }

    const rep = this.rep!
    this.trackFrame(rep, timestamp, kneeAngle, hipAngle, visibility)

    if (this.state === 'standing_up') {
      if (kneeAngle <= rep.maxKnee - 10 && kneeAngle <= r.startAngle + 15) {
        this.state = 'sitting_down'
        rep.minKneeAfter = kneeAngle
        rep.minKneeAfterAt = timestamp
      }
      return { ...base, state: this.state }
    }

    // sitting_down
    if (kneeAngle < rep.minKneeAfter) {
      rep.minKneeAfter = kneeAngle
      rep.minKneeAfterAt = timestamp
    }

    const standingAgain = kneeAngle > rep.minKneeAfter + 10
    const settled =
      timestamp - rep.minKneeAfterAt >= r.settleMs &&
      kneeAngle <= r.sitAngle + 10 &&
      hipAngle <= r.sitAngle + 15
    const restarted = kneeAngle > r.startAngle && hipAngle > r.startAngle

    if (!standingAgain && !settled && !restarted) {
      return { ...base, state: this.state }
    }

    const result = this.finishRep(timestamp)
    this.state = 'ready'
    if (restarted) {
      this.startRep(timestamp, landmarks!, kneeAngle, hipAngle, visibility)
      this.state = 'standing_up'
    }
    return { ...base, state: this.state, rep: result ?? undefined }
  }

  flush(timestamp: number): RepResult | null {
    if (this.state !== 'sitting_down' || !this.rep) {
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
    knee: number,
    hip: number,
    visibility: number,
  ) {
    this.rep = {
      startedAt: t,
      frames: [
        {
          t: 0,
          elbowAngle: null,
          shoulderAngle: null,
          primaryAngle: round1(knee),
          secondaryAngle: round1(hip),
          landmarks: compactLandmarks(landmarks),
        },
      ],
      tracked: 0,
      total: 1,
      visibilitySum: 0,
      maxKnee: knee,
      maxHip: hip,
      minKneeAfter: knee,
      minKneeAfterAt: t,
      kneeSeries: [],
      lastTrackedAt: t,
    }
    this.trackFrame(this.rep, t, knee, hip, visibility)
  }

  private trackFrame(
    rep: ActiveRep,
    t: number,
    knee: number,
    hip: number,
    visibility: number,
  ) {
    rep.tracked += 1
    rep.visibilitySum += visibility
    rep.lastTrackedAt = t
    rep.maxKnee = Math.max(rep.maxKnee, knee)
    rep.maxHip = Math.max(rep.maxHip, hip)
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

    const kneeExtended = rep.maxKnee >= r.standKneeAngle
    const hipExtended = rep.maxHip >= r.standHipAngle
    const fullyStood = kneeExtended && hipExtended
    margins.push(Math.abs(rep.maxKnee - r.standKneeAngle))
    if (!fullyStood) {
      feedback.push({
        code: 'stand_tall',
        severity: 'error',
        message: 'Stand up fully straight before sitting back down.',
      })
    }

    const seated = rep.minKneeAfter <= r.sitAngle
    margins.push(Math.abs(rep.minKneeAfter - r.sitAngle))
    if (!seated) {
      feedback.push({
        code: 'sit_back_down',
        severity: 'error',
        message: 'Sit all the way down into the chair between reps.',
      })
    }

    if (durationMs < r.minRepDurationMs) {
      feedback.push({
        code: 'control_tempo',
        severity: 'tip',
        message: 'Control your pace - do not rush standing up or dropping down.',
      })
    }

    const isCorrect = fullyStood && seated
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
        secondaryMaxAngle: round1(rep.maxHip),
        exerciseId: 'sit_to_stand',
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
