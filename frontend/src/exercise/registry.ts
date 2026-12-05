import { BicepCurlAnalyzer } from './bicepCurl'
import { EXERCISE_CATALOG, getExerciseById, type ExerciseCatalogEntry } from './catalog'
import type { AnalyzerOptions, ExerciseDetector } from './detector'
import { HeelRaiseAnalyzer } from './detectors/heelRaise'
import { KneeExtensionAnalyzer } from './detectors/kneeExtension'
import { ShoulderAbductionAnalyzer } from './detectors/shoulderAbduction'
import { ShoulderFlexionAnalyzer } from './detectors/shoulderFlexion'
import { SitToStandAnalyzer } from './detectors/sitToStand'
import { StraightLegRaiseAnalyzer } from './detectors/straightLegRaise'
import { armVisibility, bodyVisibility, footVisibility, legVisibility, POSE } from './geometry'
import type { Landmark, Side } from './types'

export function normalizeExerciseId(exerciseId?: string | null): string {
  if (!exerciseId) return 'bicep_curl'
  const norm = exerciseId.trim().toLowerCase().replace(/-/g, '_')
  return norm
}

export function getExerciseDefinition(exerciseId?: string | null): ExerciseCatalogEntry {
  const norm = normalizeExerciseId(exerciseId)
  const entry = getExerciseById(norm)
  if (entry) return entry
  return EXERCISE_CATALOG[0] // Default to bicep curl fallback
}

export function getAllExercises(): ExerciseCatalogEntry[] {
  return EXERCISE_CATALOG
}

export function getExerciseDetector(exerciseId: string, options: AnalyzerOptions): ExerciseDetector {
  const norm = normalizeExerciseId(exerciseId)
  switch (norm) {
    case 'shoulder_flexion':
      return new ShoulderFlexionAnalyzer(options)
    case 'shoulder_abduction':
      return new ShoulderAbductionAnalyzer(options)
    case 'knee_extension':
      return new KneeExtensionAnalyzer(options)
    case 'straight_leg_raise':
      return new StraightLegRaiseAnalyzer(options)
    case 'sit_to_stand':
      return new SitToStandAnalyzer(options)
    case 'heel_raise':
      return new HeelRaiseAnalyzer(options)
    case 'bicep_curl':
    default:
      return new BicepCurlAnalyzer(options)
  }
}

export interface SetupCheckResult {
  person: boolean
  targetJointsVisible: boolean
  targetJointsInFrame: boolean
  postureReady: boolean
  labels: { key: string; label: string; ok: boolean }[]
}

export function computeExerciseSetupChecks(
  exerciseId: string,
  landmarks: Landmark[] | null,
  side: Side,
): SetupCheckResult {
  if (!landmarks || landmarks.length < 33) {
    return {
      person: false,
      targetJointsVisible: false,
      targetJointsInFrame: false,
      postureReady: false,
      labels: [
        { key: 'person', label: 'You are visible to the camera', ok: false },
        { key: 'targetJointsVisible', label: 'Exercise joints are clearly visible', ok: false },
        { key: 'targetJointsInFrame', label: 'Key joints stay inside the camera frame', ok: false },
      ],
    }
  }

  const norm = normalizeExerciseId(exerciseId)
  const idx = POSE[side]

  const inFrame = (indices: number[]) =>
    indices.every((i) => {
      const l = landmarks[i]
      return l && l.x > 0.02 && l.x < 0.98 && l.y > 0.02 && l.y < 0.98
    })

  switch (norm) {
    case 'knee_extension': {
      const legVis = legVisibility(landmarks, side) >= 0.55
      const legInFrame = inFrame([idx.hip, idx.knee, idx.ankle])
      return {
        person: true,
        targetJointsVisible: legVis,
        targetJointsInFrame: legInFrame,
        postureReady: legVis && legInFrame,
        labels: [
          { key: 'person', label: 'You are visible to the camera', ok: true },
          { key: 'targetJointsVisible', label: 'Hip, knee and ankle are clearly visible', ok: legVis },
          { key: 'targetJointsInFrame', label: 'Leg stays inside the camera frame', ok: legInFrame },
          { key: 'postureReady', label: 'Seated posture ready with knee bent ~90°', ok: legVis && legInFrame },
        ],
      }
    }

    case 'straight_leg_raise': {
      const bodyVis = bodyVisibility(landmarks, side) >= 0.55
      const bodyInFrame = inFrame([idx.shoulder, idx.hip, idx.knee, idx.ankle])
      return {
        person: true,
        targetJointsVisible: bodyVis,
        targetJointsInFrame: bodyInFrame,
        postureReady: bodyVis && bodyInFrame,
        labels: [
          { key: 'person', label: 'You are visible to the camera', ok: true },
          { key: 'targetJointsVisible', label: 'Shoulder, hip, knee and ankle are visible', ok: bodyVis },
          { key: 'targetJointsInFrame', label: 'Full body stays inside camera frame', ok: bodyInFrame },
          { key: 'postureReady', label: 'Lying flat with leg resting straight', ok: bodyVis && bodyInFrame },
        ],
      }
    }

    case 'sit_to_stand': {
      const bodyVis = bodyVisibility(landmarks, side) >= 0.55
      const bodyInFrame = inFrame([idx.shoulder, idx.hip, idx.knee, idx.ankle])
      return {
        person: true,
        targetJointsVisible: bodyVis,
        targetJointsInFrame: bodyInFrame,
        postureReady: bodyVis && bodyInFrame,
        labels: [
          { key: 'person', label: 'You are visible to the camera', ok: true },
          { key: 'targetJointsVisible', label: 'Shoulder, hip, knee and ankle are visible', ok: bodyVis },
          { key: 'targetJointsInFrame', label: 'Full body visible for sitting and standing', ok: bodyInFrame },
          { key: 'postureReady', label: 'Seated ready to stand', ok: bodyVis && bodyInFrame },
        ],
      }
    }

    case 'heel_raise': {
      const footVis = footVisibility(landmarks, side) >= 0.45
      const footInFrame = inFrame([idx.knee, idx.ankle, idx.heel, idx.footIndex])
      return {
        person: true,
        targetJointsVisible: footVis,
        targetJointsInFrame: footInFrame,
        postureReady: footVis && footInFrame,
        labels: [
          { key: 'person', label: 'You are visible to the camera', ok: true },
          { key: 'targetJointsVisible', label: 'Knee, ankle, heel and foot are visible', ok: footVis },
          { key: 'targetJointsInFrame', label: 'Feet stay inside frame at floor level', ok: footInFrame },
          { key: 'postureReady', label: 'Standing upright flat on floor', ok: footVis && footInFrame },
        ],
      }
    }

    case 'shoulder_flexion':
    case 'shoulder_abduction':
    case 'bicep_curl':
    default: {
      const armVis = armVisibility(landmarks, side) >= 0.55
      const armInFrame = inFrame([idx.shoulder, idx.elbow, idx.wrist])
      const hipVis = (landmarks[idx.hip]?.visibility ?? 0) >= 0.5
      return {
        person: true,
        targetJointsVisible: armVis,
        targetJointsInFrame: armInFrame,
        postureReady: armVis && armInFrame,
        labels: [
          { key: 'person', label: 'You are visible to the camera', ok: true },
          { key: 'targetJointsVisible', label: 'Shoulder, elbow and wrist are clearly visible', ok: armVis },
          { key: 'targetJointsInFrame', label: 'Active arm stays inside frame', ok: armInFrame },
          { key: 'hipVisible', label: 'Hip visible (checks posture & stability)', ok: hipVis },
        ],
      }
    }
  }
}
