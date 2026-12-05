import { describe, expect, it } from 'vitest'
import { getExerciseDetector } from './registry'
import {
  runScenario,
  validateExerciseScenarios,
  type ExerciseValidationScenario,
} from './validation'

describe('Exercise Validation Suite (Requirement 4 & 11)', () => {
  // 1. Bicep Curl
  describe('Bicep Curl Validation', () => {
    const singleRep: ExerciseValidationScenario = {
      name: 'Single complete clean rep',
      description: 'Full extension 170° to curl 45° and back to 170°',
      referenceCompletedReps: 1,
      frames: [
        { primaryValue: 170, durationMs: 400 },
        { primaryValue: 45, durationMs: 900 },
        { primaryValue: 170, durationMs: 900 },
        { primaryValue: 170, durationMs: 500 },
      ],
    }

    const tenReps: ExerciseValidationScenario = {
      name: 'Ten consecutive complete reps',
      description: 'Ten clean consecutive repetitions',
      referenceCompletedReps: 10,
      frames: [
        { primaryValue: 170, durationMs: 300 },
        ...Array.from({ length: 10 }, () => [
          { primaryValue: 45, durationMs: 800 },
          { primaryValue: 165, durationMs: 800 },
          { primaryValue: 165, durationMs: 300 },
        ]).flat(),
      ],
    }

    const partialRep: ExerciseValidationScenario = {
      name: 'Partial shallow movement (incomplete curl)',
      description: 'Bends only to 125°, never crosses 110° minCount threshold',
      referenceCompletedReps: 0,
      frames: [
        { primaryValue: 170, durationMs: 400 },
        { primaryValue: 125, durationMs: 800 },
        { primaryValue: 170, durationMs: 800 },
        { primaryValue: 170, durationMs: 400 },
      ],
    }

    const doubleCountCheck: ExerciseValidationScenario = {
      name: 'Peak pause / oscillation prevents duplicate count',
      description: 'Small oscillation at top of curl does not register 2 reps',
      referenceCompletedReps: 1,
      frames: [
        { primaryValue: 170, durationMs: 400 },
        { primaryValue: 50, durationMs: 800 },
        { primaryValue: 58, durationMs: 300 },
        { primaryValue: 48, durationMs: 300 },
        { primaryValue: 170, durationMs: 900 },
        { primaryValue: 170, durationMs: 500 },
      ],
    }

    it('validates bicep curl scenario suite with 100% rep counting accuracy', () => {
      const result = validateExerciseScenarios('bicep_curl', 'Bicep Curl', [
        singleRep,
        tenReps,
        partialRep,
        doubleCountCheck,
      ])

      expect(result.falseCounts).toBe(0)
      expect(result.missedCounts).toBe(0)
      expect(result.countingAccuracyPct).toBe(100)
    })
  })

  // 2. Shoulder Flexion
  describe('Shoulder Flexion Validation', () => {
    const singleRep: ExerciseValidationScenario = {
      name: 'Single complete clean shoulder flexion',
      description: 'Arm raised from 20° to 155° overhead and lowered back to 20°',
      referenceCompletedReps: 1,
      frames: [
        { primaryValue: 20, durationMs: 400 },
        { primaryValue: 155, durationMs: 1000 },
        { primaryValue: 25, durationMs: 1000 },
        { primaryValue: 20, durationMs: 500 },
      ],
    }

    const tenReps: ExerciseValidationScenario = {
      name: 'Ten consecutive complete shoulder flexions',
      description: 'Ten overhead raises with controlled return',
      referenceCompletedReps: 10,
      frames: [
        { primaryValue: 20, durationMs: 300 },
        ...Array.from({ length: 10 }, () => [
          { primaryValue: 150, durationMs: 800 },
          { primaryValue: 25, durationMs: 800 },
          { primaryValue: 25, durationMs: 300 },
        ]).flat(),
      ],
    }

    const partialRep: ExerciseValidationScenario = {
      name: 'Partial shallow shoulder raise',
      description: 'Arm raises only to 50°, below minCountAngle 75°',
      referenceCompletedReps: 0,
      frames: [
        { primaryValue: 20, durationMs: 400 },
        { primaryValue: 50, durationMs: 800 },
        { primaryValue: 20, durationMs: 800 },
        { primaryValue: 20, durationMs: 400 },
      ],
    }

    const jitterScenario: ExerciseValidationScenario = {
      name: 'Repetition with camera jitter',
      description: 'Complete rep with moderate landmark jitter',
      referenceCompletedReps: 1,
      frames: [
        { primaryValue: 20, durationMs: 400, jitterDeg: 3 },
        { primaryValue: 155, durationMs: 900, jitterDeg: 4 },
        { primaryValue: 25, durationMs: 900, jitterDeg: 3 },
        { primaryValue: 20, durationMs: 500, jitterDeg: 2 },
      ],
    }

    it('validates shoulder flexion scenario suite with 100% rep counting accuracy', () => {
      const result = validateExerciseScenarios('shoulder_flexion', 'Shoulder Flexion', [
        singleRep,
        tenReps,
        partialRep,
        jitterScenario,
      ])

      expect(result.falseCounts).toBe(0)
      expect(result.missedCounts).toBe(0)
      expect(result.countingAccuracyPct).toBe(100)
    })

    it('detects incomplete range of motion and provides corrective feedback', () => {
      const reps = runScenario('shoulder_flexion', {
        name: 'Incomplete elevation',
        description: 'Raises to 110° instead of 140° target',
        referenceCompletedReps: 1,
        frames: [
          { primaryValue: 20, durationMs: 400 },
          { primaryValue: 110, durationMs: 900 },
          { primaryValue: 20, durationMs: 900 },
          { primaryValue: 20, durationMs: 500 },
        ],
      })

      expect(reps).toHaveLength(1)
      expect(reps[0].isCorrect).toBe(false)
      expect(reps[0].feedback.some((f) => f.code === 'lift_higher')).toBe(true)
    })
  })

  // 3. Shoulder Abduction
  describe('Shoulder Abduction Validation', () => {
    const singleRep: ExerciseValidationScenario = {
      name: 'Single complete clean shoulder abduction',
      description: 'Arm raised sideways from 20° to 145° and lowered back to 20°',
      referenceCompletedReps: 1,
      frames: [
        { primaryValue: 20, durationMs: 400 },
        { primaryValue: 145, durationMs: 1000 },
        { primaryValue: 25, durationMs: 1000 },
        { primaryValue: 20, durationMs: 500 },
      ],
    }

    const tenReps: ExerciseValidationScenario = {
      name: 'Ten consecutive complete shoulder abductions',
      description: 'Ten lateral arm raises',
      referenceCompletedReps: 10,
      frames: [
        { primaryValue: 20, durationMs: 300 },
        ...Array.from({ length: 10 }, () => [
          { primaryValue: 140, durationMs: 800 },
          { primaryValue: 25, durationMs: 800 },
          { primaryValue: 25, durationMs: 300 },
        ]).flat(),
      ],
    }

    const partialRep: ExerciseValidationScenario = {
      name: 'Partial shallow shoulder abduction',
      description: 'Arm raises only to 50°, below minCount threshold',
      referenceCompletedReps: 0,
      frames: [
        { primaryValue: 20, durationMs: 400 },
        { primaryValue: 50, durationMs: 800 },
        { primaryValue: 20, durationMs: 800 },
        { primaryValue: 20, durationMs: 400 },
      ],
    }

    it('validates shoulder abduction scenario suite with 100% rep counting accuracy', () => {
      const result = validateExerciseScenarios('shoulder_abduction', 'Shoulder Abduction', [
        singleRep,
        tenReps,
        partialRep,
      ])

      expect(result.falseCounts).toBe(0)
      expect(result.missedCounts).toBe(0)
      expect(result.countingAccuracyPct).toBe(100)
    })
  })

  // 4. Seated Knee Extension
  describe('Knee Extension Validation', () => {
    const singleRep: ExerciseValidationScenario = {
      name: 'Single complete clean knee extension',
      description: 'Seated at 90°, extends to 170° straight, returns to 95°',
      referenceCompletedReps: 1,
      frames: [
        { primaryValue: 90, durationMs: 400 },
        { primaryValue: 170, durationMs: 900 },
        { primaryValue: 95, durationMs: 900 },
        { primaryValue: 90, durationMs: 500 },
      ],
    }

    const tenReps: ExerciseValidationScenario = {
      name: 'Ten consecutive clean seated knee extensions',
      description: 'Ten full leg extensions from chair',
      referenceCompletedReps: 10,
      frames: [
        { primaryValue: 90, durationMs: 300 },
        ...Array.from({ length: 10 }, () => [
          { primaryValue: 168, durationMs: 800 },
          { primaryValue: 95, durationMs: 800 },
          { primaryValue: 95, durationMs: 300 },
        ]).flat(),
      ],
    }

    const partialRep: ExerciseValidationScenario = {
      name: 'Partial shallow kick',
      description: 'Extends only to 120°, below minCountAngle 135°',
      referenceCompletedReps: 0,
      frames: [
        { primaryValue: 90, durationMs: 400 },
        { primaryValue: 120, durationMs: 800 },
        { primaryValue: 90, durationMs: 800 },
        { primaryValue: 90, durationMs: 400 },
      ],
    }

    it('validates knee extension scenario suite with 100% rep counting accuracy', () => {
      const result = validateExerciseScenarios('knee_extension', 'Seated Knee Extension', [
        singleRep,
        tenReps,
        partialRep,
      ])

      expect(result.falseCounts).toBe(0)
      expect(result.missedCounts).toBe(0)
      expect(result.countingAccuracyPct).toBe(100)
    })

    it('flags incomplete terminal extension', () => {
      const reps = runScenario('knee_extension', {
        name: 'Incomplete extension',
        description: 'Reaches only 145° instead of 160° terminal extension',
        referenceCompletedReps: 1,
        frames: [
          { primaryValue: 90, durationMs: 400 },
          { primaryValue: 145, durationMs: 900 },
          { primaryValue: 95, durationMs: 900 },
          { primaryValue: 90, durationMs: 500 },
        ],
      })

      expect(reps).toHaveLength(1)
      expect(reps[0].isCorrect).toBe(false)
      expect(reps[0].feedback.some((f) => f.code === 'extend_further')).toBe(true)
    })
  })

  // 5. Straight Leg Raise
  describe('Straight Leg Raise Validation', () => {
    const singleRep: ExerciseValidationScenario = {
      name: 'Single complete straight leg raise',
      description: 'Lying flat 178°, raises to 130° (~48° lift), returns flat to 175°',
      referenceCompletedReps: 1,
      frames: [
        { primaryValue: 178, durationMs: 400 },
        { primaryValue: 130, durationMs: 900 },
        { primaryValue: 175, durationMs: 900 },
        { primaryValue: 178, durationMs: 500 },
      ],
    }

    const tenReps: ExerciseValidationScenario = {
      name: 'Ten consecutive straight leg raises',
      description: 'Ten complete supine leg lifts',
      referenceCompletedReps: 10,
      frames: [
        { primaryValue: 178, durationMs: 300 },
        ...Array.from({ length: 10 }, () => [
          { primaryValue: 132, durationMs: 800 },
          { primaryValue: 174, durationMs: 800 },
          { primaryValue: 174, durationMs: 300 },
        ]).flat(),
      ],
    }

    const partialRep: ExerciseValidationScenario = {
      name: 'Partial shallow leg lift',
      description: 'Lifts only to 155°, below minCountAngle 148°',
      referenceCompletedReps: 0,
      frames: [
        { primaryValue: 178, durationMs: 400 },
        { primaryValue: 155, durationMs: 800 },
        { primaryValue: 178, durationMs: 800 },
        { primaryValue: 178, durationMs: 400 },
      ],
    }

    it('validates straight leg raise scenario suite with 100% rep counting accuracy', () => {
      const result = validateExerciseScenarios('straight_leg_raise', 'Straight Leg Raise', [
        singleRep,
        tenReps,
        partialRep,
      ])

      expect(result.falseCounts).toBe(0)
      expect(result.missedCounts).toBe(0)
      expect(result.countingAccuracyPct).toBe(100)
    })
  })

  // 6. Sit-to-Stand
  describe('Sit-to-Stand Validation', () => {
    const singleRep: ExerciseValidationScenario = {
      name: 'Single complete sit-to-stand',
      description: 'Seated at 90°, stands fully to 172°, sits back down to 92°',
      referenceCompletedReps: 1,
      frames: [
        { primaryValue: 90, durationMs: 500 },
        { primaryValue: 172, durationMs: 1000 },
        { primaryValue: 92, durationMs: 1000 },
        { primaryValue: 90, durationMs: 600 },
      ],
    }

    const tenReps: ExerciseValidationScenario = {
      name: 'Ten consecutive sit-to-stand transfers',
      description: 'Ten standing and sitting cycles',
      referenceCompletedReps: 10,
      frames: [
        { primaryValue: 90, durationMs: 400 },
        ...Array.from({ length: 10 }, () => [
          { primaryValue: 170, durationMs: 900 },
          { primaryValue: 95, durationMs: 900 },
          { primaryValue: 95, durationMs: 400 },
        ]).flat(),
      ],
    }

    const partialRep: ExerciseValidationScenario = {
      name: 'Partial rise without standing',
      description: 'Rises slightly to 110°, never passes minCount threshold',
      referenceCompletedReps: 0,
      frames: [
        { primaryValue: 90, durationMs: 400 },
        { primaryValue: 110, durationMs: 700 },
        { primaryValue: 90, durationMs: 700 },
        { primaryValue: 90, durationMs: 400 },
      ],
    }

    it('validates sit-to-stand scenario suite with 100% rep counting accuracy', () => {
      const result = validateExerciseScenarios('sit_to_stand', 'Sit-to-Stand', [
        singleRep,
        tenReps,
        partialRep,
      ])

      expect(result.falseCounts).toBe(0)
      expect(result.missedCounts).toBe(0)
      expect(result.countingAccuracyPct).toBe(100)
    })
  })

  // 7. Heel Raise
  describe('Heel Raise Validation', () => {
    const singleRep: ExerciseValidationScenario = {
      name: 'Single complete standing heel raise',
      description: 'Flat floor (0.02) to high plantarflexion (0.30) and back to floor (0.03)',
      referenceCompletedReps: 1,
      frames: [
        { primaryValue: 0.02, durationMs: 400 },
        { primaryValue: 0.30, durationMs: 800 },
        { primaryValue: 0.03, durationMs: 800 },
        { primaryValue: 0.02, durationMs: 500 },
      ],
    }

    const tenReps: ExerciseValidationScenario = {
      name: 'Ten consecutive clean heel raises',
      description: 'Ten full calf raises onto balls of feet',
      referenceCompletedReps: 10,
      frames: [
        { primaryValue: 0.02, durationMs: 300 },
        ...Array.from({ length: 10 }, () => [
          { primaryValue: 0.28, durationMs: 700 },
          { primaryValue: 0.04, durationMs: 700 },
          { primaryValue: 0.04, durationMs: 300 },
        ]).flat(),
      ],
    }

    const partialRep: ExerciseValidationScenario = {
      name: 'Partial heel shift without lift',
      description: 'Heels lift only to 0.10, below minCountRatio 0.18',
      referenceCompletedReps: 0,
      frames: [
        { primaryValue: 0.02, durationMs: 400 },
        { primaryValue: 0.10, durationMs: 600 },
        { primaryValue: 0.02, durationMs: 600 },
        { primaryValue: 0.02, durationMs: 400 },
      ],
    }

    it('validates heel raise scenario suite with 100% rep counting accuracy', () => {
      const result = validateExerciseScenarios('heel_raise', 'Standing Heel Raise', [
        singleRep,
        tenReps,
        partialRep,
      ])

      expect(result.falseCounts).toBe(0)
      expect(result.missedCounts).toBe(0)
      expect(result.countingAccuracyPct).toBe(100)
    })
  })

  // State reset verification
  describe('Exercise State Reset and Session Isolation', () => {
    it('resets repetition counts and internal state when starting a new session', () => {
      const detector = getExerciseDetector('knee_extension', { side: 'left' })
      expect(detector.reps).toBe(0)

      // Feed frames for 1 rep
      detector.update(
        Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 })),
        0,
      )
      detector.reset()
      expect(detector.reps).toBe(0)
    })

    it('cleanly isolates detectors when switching between different exercises', () => {
      const bicep = getExerciseDetector('bicep_curl', { side: 'right' })
      const knee = getExerciseDetector('knee_extension', { side: 'right' })

      expect(bicep.exerciseId).toBe('bicep_curl')
      expect(knee.exerciseId).toBe('knee_extension')
      expect(bicep.getPrimaryAngleName()).toBe('Elbow angle')
      expect(knee.getPrimaryAngleName()).toBe('Knee angle')
    })
  })
})
