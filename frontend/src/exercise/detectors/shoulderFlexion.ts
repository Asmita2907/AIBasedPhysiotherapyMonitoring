import { armVisibility, compactLandmarks, jointAngle, POSE, verticalAngle } from '../geometry'
import { repConfidence, secondDifference } from '../bicepCurl'
import type { Feedback, Landmark, RepFrame, RepResult, Side } from '../types'
import type { AnalyzerOptions, ExerciseDetector, FrameUpdate } from '../detector'

export interface ShoulderFlexionRules {
  /** Elevation angle (deg) target for full overhead flexion. */
  targetFlexionAngle: number
  /** Angle at or below which the arm is considered fully lowered. */
  loweredAngle: number
  /** Movement starts when arm elevation rises past this. */
  startAngle: number
  /** Minimum elevation needed to count as a rep attempt. */
  minCountAngle: number
  /** Maximum allowable trunk backward lean deviation (deg). */
  maxTrunkLean: number
  /** Minimum elbow angle to ensure arm is kept straight. */
  minElbowAngle: number
  /** Reps faster than this get a tempo tip. */
  minRepDurationMs: number
  /** Minimum landmark visibility. */
  minVisibility: number
  /** Settle duration at bottom. */
  settleMs: number
  /** Drop tracking if arm lost for this long. */
  lostTrackingMs: number
}

export const DEFAULT_SHOULDER_FLEXION_RULES: ShoulderFlexionRules = {
  targetFlexionAngle: 140,
  loweredAngle: 35,
  startAngle: 45,
  minCountAngle: 75,
  maxTrunkLean: 25,
  minElbowAngle: 140,
  minRepDurationMs: 1200,
  minVisibility: 0.5,
  settleMs: 400,
  lostTrackingMs: 1500,
}

export type FlexionState = 'ready' | 'raising' | 'returning'

interface ActiveRep {
  startedAt: number
  frames: RepFrame[]
  tracked: number
  total: number
  visibilitySum: number
  maxElevation: number
  minElevationAfter: number
  minElevationAfterAt: number
  maxTrunkLean: number
  minElbow: number
  elevationSeries: number[]
  lastTrackedAt: number
}

const round1 = (n: number) => Math.round(n * 10) / 10
const round3 = (n: number) => Math.round(n * 1000) / 1000

export class ShoulderFlexionAnalyzer implements ExerciseDetector {
  readonly exerciseId = 'shoulder_flexion'
  readonly side: Side
  readonly rules: ShoulderFlexionRules
  confidenceThreshold: number
  private aspect: number
  private state: FlexionState = 'ready'
  private rep: ActiveRep | null = null
  private repCount = 0

  constructor(options: AnalyzerOptions) {
    this.side = options.side
    this.aspect = options.aspect ?? 1
    this.rules = { ...DEFAULT_SHOULDER_FLEXION_RULES, ...(options.rules as Partial<ShoulderFlexionRules>) }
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
    return 'Shoulder flexion'
  }

  getSecondaryAngleName(): string | null {
    return 'Torso lean'
  }

  getThresholds(): { value: number; label: string }[] {
    return [
      { value: this.rules.targetFlexionAngle, label: `target ${this.rules.targetFlexionAngle}°` },
      { value: this.rules.loweredAngle, label: `down ${this.rules.loweredAngle}°` },
      { value: this.rules.maxTrunkLean, label: `max lean ${this.rules.maxTrunkLean}°` },
    ]
  }

  getCurrentNotice(state: string, primaryAngle: number | null): string {
    if (primaryAngle === null) return ''
    const deg = Math.round(primaryAngle)
    if (state === 'ready') {
      return deg < 40
        ? `📍 Arm at side - raise forward to start (current: ${deg}°)`
        : `📍 Lower arm to side to begin (current: ${deg}°)`
    }
    if (state === 'raising') {
      if (deg < 90) return `⬆️ Raising arm... (current: ${deg}°)`
      if (deg < 135) return `⬆️ Reaching higher... (current: ${deg}°)`
      return `⬇️ Peak reached! Now lower arm smoothly (current: ${deg}°)`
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

    let elevationAngle: number | null = null
    let trunkLean: number | null = null
    let elbowAngle: number | null = null

    if (landmarks && tracked) {
      if ((landmarks[idx.hip]?.visibility ?? 0) >= this.rules.minVisibility) {
        elevationAngle = jointAngle(landmarks[idx.hip], landmarks[idx.shoulder], landmarks[idx.elbow], this.aspect)
        trunkLean = verticalAngle(landmarks[idx.hip], landmarks[idx.shoulder], this.aspect)
      }
      elbowAngle = jointAngle(landmarks[idx.shoulder], landmarks[idx.elbow], landmarks[idx.wrist], this.aspect)
    }

    const base: FrameUpdate = {
      elbowAngle,
      shoulderAngle: elevationAngle,
      primaryAngle: elevationAngle,
      secondaryAngle: trunkLean,
      state: this.state,
      tracked,
    }

    if (this.rep) {
      this.rep.total += 1
      this.rep.frames.push({
        t: Math.round(timestamp - this.rep.startedAt),
        elbowAngle: elbowAngle === null ? null : round1(elbowAngle),
        shoulderAngle: elevationAngle === null ? null : round1(elevationAngle),
        primaryAngle: elevationAngle === null ? null : round1(elevationAngle),
        secondaryAngle: trunkLean === null ? null : round1(trunkLean),
        landmarks: landmarks ? compactLandmarks(landmarks) : null,
      })
    }

    if (elevationAngle === null) {
      if (this.rep && timestamp - this.rep.lastTrackedAt > this.rules.lostTrackingMs) {
        this.rep = null
        this.state = 'ready'
        return { ...base, state: this.state, trackingLost: true }
      }
      return { ...base, state: this.state }
    }

    const r = this.rules

    if (this.state === 'ready') {
      if (elevationAngle > r.startAngle) {
        this.startRep(timestamp, landmarks!, elevationAngle, trunkLean, elbowAngle, visibility)
        this.state = 'raising'
      }
      return { ...base, state: this.state }
    }

    const rep = this.rep!
    this.trackFrame(rep, timestamp, elevationAngle, trunkLean, elbowAngle, visibility)

    if (this.state === 'raising') {
      if (elevationAngle <= rep.maxElevation - 10 && elevationAngle <= r.startAngle + 15) {
        this.state = 'returning'
        rep.minElevationAfter = elevationAngle
        rep.minElevationAfterAt = timestamp
      }
      return { ...base, state: this.state }
    }

    // returning
    if (elevationAngle < rep.minElevationAfter) {
      rep.minElevationAfter = elevationAngle
      rep.minElevationAfterAt = timestamp
    }

    const raisingAgain = elevationAngle > rep.minElevationAfter + 10
    const settled = timestamp - rep.minElevationAfterAt >= r.settleMs && elevationAngle <= r.loweredAngle + 10
    const restarted = elevationAngle > r.startAngle

    if (!raisingAgain && !settled && !restarted) {
      return { ...base, state: this.state }
    }

    const result = this.finishRep(timestamp)
    this.state = 'ready'
    if (restarted) {
      this.startRep(timestamp, landmarks!, elevationAngle, trunkLean, elbowAngle, visibility)
      this.state = 'raising'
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
    elevation: number,
    trunkLean: number | null,
    elbow: number | null,
    visibility: number,
  ) {
    this.rep = {
      startedAt: t,
      frames: [
        {
          t: 0,
          elbowAngle: elbow === null ? null : round1(elbow),
          shoulderAngle: round1(elevation),
          primaryAngle: round1(elevation),
          secondaryAngle: trunkLean === null ? null : round1(trunkLean),
          landmarks: compactLandmarks(landmarks),
        },
      ],
      tracked: 0,
      total: 1,
      visibilitySum: 0,
      maxElevation: elevation,
      minElevationAfter: elevation,
      minElevationAfterAt: t,
      maxTrunkLean: trunkLean ?? 0,
      minElbow: elbow ?? 180,
      elevationSeries: [],
      lastTrackedAt: t,
    }
    this.trackFrame(this.rep, t, elevation, trunkLean, elbow, visibility)
  }

  private trackFrame(
    rep: ActiveRep,
    t: number,
    elevation: number,
    trunkLean: number | null,
    elbow: number | null,
    visibility: number,
  ) {
    rep.tracked += 1
    rep.visibilitySum += visibility
    rep.lastTrackedAt = t
    rep.maxElevation = Math.max(rep.maxElevation, elevation)
    rep.elevationSeries.push(elevation)
    if (trunkLean !== null) rep.maxTrunkLean = Math.max(rep.maxTrunkLean, trunkLean)
    if (elbow !== null) rep.minElbow = Math.min(rep.minElbow, elbow)
  }

  private finishRep(t: number): RepResult | null {
    const rep = this.rep
    this.rep = null
    if (!rep) return null
    const r = this.rules
    if (rep.maxElevation < r.minCountAngle) return null

    const durationMs = t - rep.startedAt
    const feedback: Feedback[] = []
    const margins: number[] = []

    const elevated = rep.maxElevation >= r.targetFlexionAngle
    margins.push(Math.abs(rep.maxElevation - r.targetFlexionAngle))
    if (!elevated) {
      feedback.push({
        code: 'lift_higher',
        severity: 'error',
        message: 'Raise your arm higher toward shoulder or overhead level.',
      })
    }

    const lowered = rep.minElevationAfter <= r.loweredAngle
    margins.push(Math.abs(rep.minElevationAfter - r.loweredAngle))
    if (!lowered) {
      feedback.push({
        code: 'lower_fully',
        severity: 'error',
        message: 'Lower your arm all the way back down by your side.',
      })
    }

    const postureOk = rep.maxTrunkLean <= r.maxTrunkLean
    margins.push(Math.abs(rep.maxTrunkLean - r.maxTrunkLean))
    if (!postureOk) {
      feedback.push({
        code: 'trunk_lean',
        severity: 'error',
        message: 'Keep your torso upright - avoid leaning backwards.',
      })
    }

    const elbowStraight = rep.minElbow >= r.minElbowAngle
    if (!elbowStraight) {
      feedback.push({
        code: 'keep_arm_straight',
        severity: 'tip',
        message: 'Keep your elbow straight while lifting your arm.',
      })
    }

    if (durationMs < r.minRepDurationMs) {
      feedback.push({
        code: 'too_fast',
        severity: 'tip',
        message: 'Slow down - raise and lower smoothly with control.',
      })
    }

    const isCorrect = elevated && lowered && postureOk
    if (isCorrect) {
      feedback.unshift({ code: 'good_rep', severity: 'success', message: 'Good rep!' })
    }

    const visibility = rep.tracked ? rep.visibilitySum / rep.tracked : 0
    const trackedFraction = rep.total ? rep.tracked / rep.total : 0
    const jitter = secondDifference(rep.elevationSeries)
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
        maxShoulderAngle: round1(rep.maxElevation),
        primaryMinAngle: round1(rep.minElevationAfter),
        primaryMaxAngle: round1(rep.maxElevation),
        secondaryMaxAngle: round1(rep.maxTrunkLean),
        exerciseId: 'shoulder_flexion',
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
