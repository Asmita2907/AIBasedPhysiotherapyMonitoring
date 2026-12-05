import { getExerciseDetector } from './registry'
import type { Landmark, RepResult } from './types'

export interface ExerciseValidationScenario {
  name: string
  description: string
  referenceCompletedReps: number
  frames: {
    primaryValue: number
    secondaryValue?: number
    durationMs: number
    visibility?: number
    missing?: boolean
    jitterDeg?: number
  }[]
}

export interface ExerciseValidationResult {
  exerciseId: string
  exerciseName: string
  status: 'validated' | 'experimental'
  totalScenarios: number
  referenceCompletedReps: number
  predictedReps: number
  correctlyDetectedCompletedReps: number
  falseCounts: number
  missedCounts: number
  countingAccuracyPct: number
  scenarioResults: {
    scenarioName: string
    referenceCount: number
    detectedCount: number
    passed: boolean
  }[]
}

const FPS = 30
const DT = 1000 / FPS

/**
 * Generates synthetic 33-point MediaPipe pose landmarks for each exercise
 * with geometrically accurate coordinates for the requested joint values.
 */
export function generateSyntheticPose(
  exerciseId: string,
  primaryValue: number,
  secondaryValue = 0,
  visibility = 0.95,
  jitterDeg = 0,
): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility }))
  const noise = (Math.random() - 0.5) * (jitterDeg * Math.PI) / 180

  switch (exerciseId) {
    case 'shoulder_flexion': {
      // Sagittal side view: Hip at (0.5, 0.6), Shoulder at (0.5, 0.3)
      // Primary value is elevation angle (deg) from resting downward
      const elevRad = (primaryValue * Math.PI) / 180 + noise
      const shoulder = { x: 0.5, y: 0.3, z: 0, visibility }
      const hip = { x: 0.5, y: 0.6, z: 0, visibility }
      // In sagittal view, raising forward moves x positive and y up
      const elbow = {
        x: shoulder.x + 0.16 * Math.sin(elevRad),
        y: shoulder.y + 0.16 * Math.cos(elevRad),
        z: 0,
        visibility,
      }
      const wrist = {
        x: elbow.x + 0.14 * Math.sin(elevRad),
        y: elbow.y + 0.14 * Math.cos(elevRad),
        z: 0,
        visibility,
      }
      lm[11] = shoulder
      lm[13] = elbow
      lm[15] = wrist
      lm[23] = hip
      break
    }

    case 'shoulder_abduction': {
      // Front view: Hip at (0.5, 0.6), Shoulder at (0.5, 0.3)
      // Primary value is abduction angle (deg) sideways
      const abdRad = (primaryValue * Math.PI) / 180 + noise
      const shoulder = { x: 0.5, y: 0.3, z: 0, visibility }
      const hip = { x: 0.5, y: 0.6, z: 0, visibility }
      const elbow = {
        x: shoulder.x + 0.16 * Math.sin(abdRad),
        y: shoulder.y + 0.16 * Math.cos(abdRad),
        z: 0,
        visibility,
      }
      const wrist = {
        x: elbow.x + 0.14 * Math.sin(abdRad),
        y: elbow.y + 0.14 * Math.cos(abdRad),
        z: 0,
        visibility,
      }
      lm[11] = shoulder
      lm[13] = elbow
      lm[15] = wrist
      lm[23] = hip
      break
    }

    case 'knee_extension': {
      // Seated side view: Hip at (0.4, 0.5), Knee at (0.6, 0.5)
      // Primary value is knee angle (deg). 90° = vertical lower leg, 180° = horizontal straight leg
      const kneeAngleRad = (primaryValue * Math.PI) / 180 + noise
      const hip = { x: 0.4, y: 0.5, z: 0, visibility }
      const knee = { x: 0.6, y: 0.5, z: 0, visibility }
      // Vector from knee to ankle rotates based on knee angle relative to hip-knee
      const toHip = Math.atan2(hip.y - knee.y, hip.x - knee.x)
      const ankleAngle = toHip + kneeAngleRad
      const ankle = {
        x: knee.x + 0.2 * Math.cos(ankleAngle),
        y: knee.y + 0.2 * Math.sin(ankleAngle),
        z: 0,
        visibility,
      }
      lm[23] = hip
      lm[25] = knee
      lm[27] = ankle
      break
    }

    case 'straight_leg_raise': {
      // Supine side view: Shoulder (0.2, 0.7), Hip (0.45, 0.7)
      // Primary value is hip angle (deg). Flat is 180°, lifted ~45° is 135°
      const hipAngleRad = (primaryValue * Math.PI) / 180 + noise
      const shoulder = { x: 0.2, y: 0.7, z: 0, visibility }
      const hip = { x: 0.45, y: 0.7, z: 0, visibility }
      // Leg vector extends from hip
      const knee = {
        x: hip.x + 0.22 * Math.cos(Math.PI - hipAngleRad),
        y: hip.y - 0.22 * Math.sin(Math.PI - hipAngleRad),
        z: 0,
        visibility,
      }
      const ankle = {
        x: knee.x + 0.2 * Math.cos(Math.PI - hipAngleRad),
        y: knee.y - 0.2 * Math.sin(Math.PI - hipAngleRad),
        z: 0,
        visibility,
      }
      lm[11] = shoulder
      lm[23] = hip
      lm[25] = knee
      lm[27] = ankle
      break
    }

    case 'sit_to_stand': {
      // Side view: Primary value is knee and hip angle (deg)
      const kneeDeg = primaryValue + (Math.random() - 0.5) * jitterDeg
      const hipDeg = (secondaryValue || primaryValue) + (Math.random() - 0.5) * jitterDeg
      const ankle = { x: 0.5, y: 0.85, z: 0, visibility }
      const knee = { x: 0.5, y: 0.62, z: 0, visibility }
      const toAnkle = Math.atan2(ankle.y - knee.y, ankle.x - knee.x)
      const hipAngleFromKnee = toAnkle + (kneeDeg * Math.PI) / 180
      const hip = {
        x: knee.x + 0.23 * Math.cos(hipAngleFromKnee),
        y: knee.y + 0.23 * Math.sin(hipAngleFromKnee),
        z: 0,
        visibility,
      }
      const toKnee = Math.atan2(knee.y - hip.y, knee.x - hip.x)
      const shoulderAngleFromHip = toKnee + (hipDeg * Math.PI) / 180
      const shoulder = {
        x: hip.x + 0.28 * Math.cos(shoulderAngleFromHip),
        y: hip.y + 0.28 * Math.sin(shoulderAngleFromHip),
        z: 0,
        visibility,
      }
      lm[11] = shoulder
      lm[23] = hip
      lm[25] = knee
      lm[27] = ankle
      break
    }

    case 'heel_raise': {
      // Standing view: Primary value is lift ratio (0.0 to 0.35)
      const lift = primaryValue + noise
      const ankle = { x: 0.5, y: 0.8 - lift * 0.1, z: 0, visibility }
      const knee = { x: 0.5, y: 0.55, z: 0, visibility }
      const hip = { x: 0.5, y: 0.3, z: 0, visibility }
      const toe = { x: 0.58, y: 0.85, z: 0, visibility }
      const heel = { x: 0.45, y: 0.85 - lift * 0.13, z: 0, visibility }
      lm[23] = hip
      lm[25] = knee
      lm[27] = ankle
      lm[29] = heel
      lm[31] = toe
      break
    }

    case 'bicep_curl':
    default: {
      const s = (10 * Math.PI) / 180
      const shoulder = { x: 0.5, y: 0.3, z: 0, visibility }
      const elbow = { x: shoulder.x + 0.15 * Math.sin(s), y: shoulder.y + 0.15 * Math.cos(s), z: 0, visibility }
      const toShoulder = Math.atan2(shoulder.y - elbow.y, shoulder.x - elbow.x)
      const w = toShoulder + ((primaryValue + noise) * Math.PI) / 180
      const wrist = { x: elbow.x + 0.13 * Math.cos(w), y: elbow.y + 0.13 * Math.sin(w), z: 0, visibility }
      lm[11] = shoulder
      lm[13] = elbow
      lm[15] = wrist
      lm[23] = { x: 0.5, y: 0.6, z: 0, visibility }
      break
    }
  }

  return lm
}

/**
 * Runs a scenario through an exercise analyzer and collects detected reps.
 */
export function runScenario(
  exerciseId: string,
  scenario: ExerciseValidationScenario,
  side: 'left' | 'right' = 'left',
): RepResult[] {
  const detector = getExerciseDetector(exerciseId, { side })
  const detectedReps: RepResult[] = []
  let t = 0

  for (const seg of scenario.frames) {
    const framesCount = Math.max(1, Math.round(seg.durationMs / DT))
    for (let i = 1; i <= framesCount; i++) {
      let lm: Landmark[] | null = null
      if (!seg.missing) {
        lm = generateSyntheticPose(
          exerciseId,
          seg.primaryValue,
          seg.secondaryValue ?? 0,
          seg.visibility ?? 0.95,
          seg.jitterDeg ?? 0,
        )
      }
      const update = detector.update(lm, t)
      if (update.rep) detectedReps.push(update.rep)
      t += DT
    }
  }

  const flushed = detector.flush(t)
  if (flushed) detectedReps.push(flushed)

  return detectedReps
}

export function validateExerciseScenarios(
  exerciseId: string,
  exerciseName: string,
  scenarios: ExerciseValidationScenario[],
): ExerciseValidationResult {
  let referenceCompletedReps = 0
  let predictedReps = 0
  let correctlyDetectedCompletedReps = 0
  let falseCounts = 0
  let missedCounts = 0

  const scenarioResults = scenarios.map((scenario) => {
    const reps = runScenario(exerciseId, scenario)
    referenceCompletedReps += scenario.referenceCompletedReps
    predictedReps += reps.length

    const detectedCount = reps.length
    const expected = scenario.referenceCompletedReps

    if (detectedCount === expected) {
      correctlyDetectedCompletedReps += detectedCount
    } else if (detectedCount > expected) {
      correctlyDetectedCompletedReps += expected
      falseCounts += detectedCount - expected
    } else {
      correctlyDetectedCompletedReps += detectedCount
      missedCounts += expected - detectedCount
    }

    return {
      scenarioName: scenario.name,
      referenceCount: expected,
      detectedCount,
      passed: detectedCount === expected,
    }
  })

  const countingAccuracyPct =
    referenceCompletedReps > 0
      ? Math.round((correctlyDetectedCompletedReps / referenceCompletedReps) * 1000) / 10
      : 100

  return {
    exerciseId,
    exerciseName,
    status: 'validated',
    totalScenarios: scenarios.length,
    referenceCompletedReps,
    predictedReps,
    correctlyDetectedCompletedReps,
    falseCounts,
    missedCounts,
    countingAccuracyPct,
    scenarioResults,
  }
}
