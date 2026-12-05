import { armVisibility, compactLandmarks, jointAngle, POSE, verticalAngle } from '../geometry'
import { repConfidence, secondDifference } from '../bicepCurl'
import type { Feedback, Landmark, RepFrame, RepResult, Side } from '../types'
import type { AnalyzerOptions, ExerciseDetector, FrameUpdate } from '../detector'

export interface ShoulderAbductionRules {
  targetAbductionAngle: number
  loweredAngle: number
  startAngle: number
  minCountAngle: number
  maxTrunkTilt: number
  minElbowAngle: number
  minRepDurationMs: number
  minVisibility: number
  settleMs: number
  lostTrackingMs: number
}

export const DEFAULT_SHOULDER_ABDUCTION_RULES: ShoulderAbductionRules = {
  targetAbductionAngle: 135,
  loweredAngle: 40,
  startAngle: 45,
  minCountAngle: 70,
  maxTrunkTilt: 20,
  minElbowAngle: 140,
  minRepDurationMs: 1200,
  minVisibility: 0.5,
  settleMs: 400,
  lostTrackingMs: 1500,
}

export type AbductionState = 'ready' | 'abducting' | 'returning'

interface ActiveRep {
  startedAt: number
  frames: RepFrame[]
  tracked: number
  total: number
  visibilitySum: number
  maxAbduction: number
  minAbductionAfter: number
  minAbductionAfterAt: number
  maxTrunkTilt: number
  minElbow: number
  abductionSeries: number[]
  lastTrackedAt: number
}

const round1 = (n: number) => Math.round(n * 10) / 10
const round3 = (n: number) => Math.round(n * 1000) / 1000

export class ShoulderAbductionAnalyzer implements ExerciseDetector {
  readonly exerciseId = 'shoulder_abduction'
  readonly side: Side
  readonly rules: ShoulderAbductionRules
  confidenceThreshold: number
  private aspect: number
  private state: AbductionState = 'ready'
  private rep: ActiveRep | null = null
  private repCount = 0

  constructor(options: AnalyzerOptions) {
    this.side = options.side
    this.aspect = options.aspect ?? 1
    this.rules = { ...DEFAULT_SHOULDER_ABDUCTION_RULES, ...(options.rules as Partial<ShoulderAbductionRules>) }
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
    return 'Shoulder abduction'
  }

  getSecondaryAngleName(): string | null {
    return 'Elbow angle'
  }

  getThresholds(): { value: number; label: string }[] {
    return [
      { value: this.rules.targetAbductionAngle, label: `target ${this.rules.targetAbductionAngle}°` },
      { value: this.rules.loweredAngle, label: `down ${this.rules.loweredAngle}°` },
      { value: this.rules.minElbowAngle, label: `elbow straight ${this.rules.minElbowAngle}°` },
    ]
  }

  getCurrentNotice(state: string, primaryAngle: number | null): string {
    if (primaryAngle === null) return ''
    const deg = Math.round(primaryAngle)
    if (state === 'ready') {
      return deg < 40
        ? `📍 Arm at side - raise outward sideways (current: ${deg}°)`
        : `📍 Lower arm to side to begin (current: ${deg}°)`
    }
    if (state === 'abducting') {
      if (deg < 90) return `⬆️ Raising outward... (current: ${deg}°)`
      if (deg < 130) return `⬆️ Reaching higher... (current: ${deg}°)`
      return `⬇️ Peak reached! Lower sideways with control (current: ${deg}°)`
    }
    if (state === 'returning') {
      if (deg > 50) return `⬇️ Lowering arm... (current: ${deg}°)`
      return `✓ Lowered! Rep counting... (current: ${deg}°)`
    }
    return ''
  }

  update(landmarks: Landmark[] | null, timestamp: number): FrameUpdate {
    const idx = POSE[this.side]
    const visibility = landmarks ? armVisibility(landmarks, this.side) : 0
    const tracked = !!landmarks && visibility >= this.rules.minVisibility

    let abductionAngle: number | null = null
    let trunkTilt: number | null = null
    let elbowAngle: number | null = null

    if (landmarks && tracked) {
      if ((landmarks[idx.hip]?.visibility ?? 0) >= this.rules.minVisibility) {
        abductionAngle = jointAngle(landmarks[idx.hip], landmarks[idx.shoulder], landmarks[idx.elbow], this.aspect)
        trunkTilt = verticalAngle(landmarks[idx.hip], landmarks[idx.shoulder], this.aspect)
      }
      elbowAngle = jointAngle(landmarks[idx.shoulder], landmarks[idx.elbow], landmarks[idx.wrist], this.aspect)
    }

    const base: FrameUpdate = {
      elbowAngle,
      shoulderAngle: abductionAngle,
      primaryAngle: abductionAngle,
      secondaryAngle: elbowAngle,
      state: this.state,
      tracked,
    }

    if (this.rep) {
      this.rep.total += 1
      this.rep.frames.push({
        t: Math.round(timestamp - this.rep.startedAt),
        elbowAngle: elbowAngle === null ? null : round1(elbowAngle),
        shoulderAngle: abductionAngle === null ? null : round1(abductionAngle),
        primaryAngle: abductionAngle === null ? null : round1(abductionAngle),
        secondaryAngle: elbowAngle === null ? null : round1(elbowAngle),
        landmarks: landmarks ? compactLandmarks(landmarks) : null,
      })
    }

    if (abductionAngle === null) {
      if (this.rep && timestamp - this.rep.lastTrackedAt > this.rules.lostTrackingMs) {
        this.rep = null
        this.state = 'ready'
        return { ...base, state: this.state, trackingLost: true }
      }
      return { ...base, state: this.state }
    }

    const r = this.rules

    if (this.state === 'ready') {
      if (abductionAngle > r.startAngle) {
        this.startRep(timestamp, landmarks!, abductionAngle, trunkTilt, elbowAngle, visibility)
        this.state = 'abducting'
      }
      return { ...base, state: this.state }
    }

    const rep = this.rep!
    this.trackFrame(rep, timestamp, abductionAngle, trunkTilt, elbowAngle, visibility)

    if (this.state === 'abducting') {
      if (abductionAngle <= rep.maxAbduction - 10 && abductionAngle <= r.startAngle + 15) {
        this.state = 'returning'
        rep.minAbductionAfter = abductionAngle
        rep.minAbductionAfterAt = timestamp
      }
      return { ...base, state: this.state }
    }

    // returning
    if (abductionAngle < rep.minAbductionAfter) {
      rep.minAbductionAfter = abductionAngle
      rep.minAbductionAfterAt = timestamp
    }

    const raisingAgain = abductionAngle > rep.minAbductionAfter + 10
    const settled = timestamp - rep.minAbductionAfterAt >= r.settleMs && abductionAngle <= r.loweredAngle + 10
    const restarted = abductionAngle > r.startAngle

    if (!raisingAgain && !settled && !restarted) {
      return { ...base, state: this.state }
    }

    const result = this.finishRep(timestamp)
    this.state = 'ready'
    if (restarted) {
      this.startRep(timestamp, landmarks!, abductionAngle, trunkTilt, elbowAngle, visibility)
      this.state = 'abducting'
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
    abduction: number,
    trunkTilt: number | null,
    elbow: number | null,
    visibility: number,
  ) {
    this.rep = {
      startedAt: t,
      frames: [
        {
          t: 0,
          elbowAngle: elbow === null ? null : round1(elbow),
          shoulderAngle: round1(abduction),
          primaryAngle: round1(abduction),
          secondaryAngle: elbow === null ? null : round1(elbow),
          landmarks: compactLandmarks(landmarks),
        },
      ],
      tracked: 0,
      total: 1,
      visibilitySum: 0,
      maxAbduction: abduction,
      minAbductionAfter: abduction,
      minAbductionAfterAt: t,
      maxTrunkTilt: trunkTilt ?? 0,
      minElbow: elbow ?? 180,
      abductionSeries: [],
      lastTrackedAt: t,
    }
    this.trackFrame(this.rep, t, abduction, trunkTilt, elbow, visibility)
  }

  private trackFrame(
    rep: ActiveRep,
    t: number,
    abduction: number,
    trunkTilt: number | null,
    elbow: number | null,
    visibility: number,
  ) {
    rep.tracked += 1
    rep.visibilitySum += visibility
    rep.lastTrackedAt = t
    rep.maxAbduction = Math.max(rep.maxAbduction, abduction)
    rep.abductionSeries.push(abduction)
    if (trunkTilt !== null) rep.maxTrunkTilt = Math.max(rep.maxTrunkTilt, trunkTilt)
    if (elbow !== null) rep.minElbow = Math.min(rep.minElbow, elbow)
  }

  private finishRep(t: number): RepResult | null {
    const rep = this.rep
    this.rep = null
    if (!rep) return null
    const r = this.rules
    if (rep.maxAbduction < r.minCountAngle) return null

    const durationMs = t - rep.startedAt
    const feedback: Feedback[] = []
    const margins: number[] = []

    const elevated = rep.maxAbduction >= r.targetAbductionAngle
    margins.push(Math.abs(rep.maxAbduction - r.targetAbductionAngle))
    if (!elevated) {
      feedback.push({
        code: 'raise_higher',
        severity: 'error',
        message: 'Raise your arm higher out to the side toward shoulder or overhead level.',
      })
    }

    const lowered = rep.minAbductionAfter <= r.loweredAngle
    margins.push(Math.abs(rep.minAbductionAfter - r.loweredAngle))
    if (!lowered) {
      feedback.push({
        code: 'lower_fully',
        severity: 'error',
        message: 'Lower your arm all the way back down to your side.',
      })
    }

    const elbowStraight = rep.minElbow >= r.minElbowAngle
    margins.push(Math.abs(rep.minElbow - r.minElbowAngle))
    if (!elbowStraight) {
      feedback.push({
        code: 'keep_arm_straight',
        severity: 'error',
        message: 'Keep your arm straight - avoid bending your elbow.',
      })
    }

    const postureOk = rep.maxTrunkTilt <= r.maxTrunkTilt
    if (!postureOk) {
      feedback.push({
        code: 'keep_trunk_still',
        severity: 'error',
        message: 'Keep your upper body upright without tilting sideways.',
      })
    }

    if (durationMs < r.minRepDurationMs) {
      feedback.push({
        code: 'too_fast',
        severity: 'tip',
        message: 'Slow down - maintain a smooth, steady cadence.',
      })
    }

    const isCorrect = elevated && lowered && elbowStraight && postureOk
    if (isCorrect) {
      feedback.unshift({ code: 'good_rep', severity: 'success', message: 'Good rep!' })
    }

    const visibility = rep.tracked ? rep.visibilitySum / rep.tracked : 0
    const trackedFraction = rep.total ? rep.tracked / rep.total : 0
    const jitter = secondDifference(rep.abductionSeries)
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
        minElbowAngle: round1(rep.minElbow),
        maxElbowAngle: 180,
        maxShoulderAngle: round1(rep.maxAbduction),
        primaryMinAngle: round1(rep.minAbductionAfter),
        primaryMaxAngle: round1(rep.maxAbduction),
        secondaryMinAngle: round1(rep.minElbow),
        exerciseId: 'shoulder_abduction',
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
