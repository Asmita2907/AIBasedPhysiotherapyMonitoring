export type ExerciseCategory = 'upper_limb' | 'lower_limb' | 'functional' | 'mobility'
export type CameraView = 'front' | 'side' | 'any'
export type ExerciseStatus = 'validated' | 'experimental'

export interface ExerciseFormRule {
  id: string
  name: string
  description: string
  thresholdLabel: string
  feedbackMessage: string
  severity: 'error' | 'tip'
}

export interface ExerciseCatalogEntry {
  id: string
  name: string
  category: ExerciseCategory
  targetBodyArea: string
  targetMuscles: string[]
  description: string
  purpose: string
  requiredEquipment: string
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  estimatedDurationMinutes: number
  startingPosition: string
  instructions: string[]
  cameraPlacement: {
    recommendedView: CameraView
    distanceMeters: string
    guidance: string
    requiredVisibleBodyParts: string[]
  }
  relevantLandmarks: string[]
  primaryAngleLabel: string
  secondaryAngleLabel?: string
  movementPhases: string[]
  startCondition: string
  completionCondition: string
  formRules: ExerciseFormRule[]
  commonErrors: string[]
  correctiveFeedback: Record<string, string>
  knownLimitations: string[]
  status: ExerciseStatus
  unilateral: boolean
}

export const EXERCISE_CATALOG: ExerciseCatalogEntry[] = [
  {
    id: 'bicep_curl',
    name: 'Bicep Curl',
    category: 'upper_limb',
    targetBodyArea: 'Arms & Upper Body',
    targetMuscles: ['Biceps brachii', 'Brachialis', 'Brachioradialis'],
    description: 'Controlled elbow flexion and extension isolating the biceps brachii while maintaining a stable upper arm and torso.',
    purpose: 'Strengthen arm flexors, restore elbow range of motion, and enhance functional lifting capability.',
    requiredEquipment: 'Light dumbbell, resistance band, or water bottle (optional)',
    difficulty: 'beginner',
    estimatedDurationMinutes: 10,
    startingPosition: 'Stand or sit upright with arm extended down along the side of your body, palm facing forward.',
    instructions: [
      'Keep your upper arm stationary and pinned comfortably against your side.',
      'Bend your elbow smoothly, curling your hand upward toward your shoulder.',
      'Pause briefly at the top to complete full contraction.',
      'Slowly lower the arm back down until the elbow is fully extended before beginning the next repetition.',
    ],
    cameraPlacement: {
      recommendedView: 'front',
      distanceMeters: '1.5 - 2.5m',
      guidance: 'Position the camera at chest height. Ensure your shoulder, elbow, wrist, and hip of the active arm remain clearly inside the video frame throughout the exercise.',
      requiredVisibleBodyParts: ['Shoulder', 'Elbow', 'Wrist', 'Hip'],
    },
    relevantLandmarks: ['shoulder', 'elbow', 'wrist', 'hip'],
    primaryAngleLabel: 'Elbow angle',
    secondaryAngleLabel: 'Upper-arm swing',
    movementPhases: ['ready', 'curling', 'returning'],
    startCondition: 'Elbow angle bends below 130° from resting extension.',
    completionCondition: 'Elbow angle curls to <= 60°, returns to >= 150°, and upper-arm swing stays <= 35°.',
    formRules: [
      {
        id: 'curl_higher',
        name: 'Full Flexion',
        description: 'Hand must curl all the way up to the shoulder (elbow angle <= 60°).',
        thresholdLabel: 'curled <= 60°',
        feedbackMessage: 'Curl higher - bring your hand closer to your shoulder.',
        severity: 'error',
      },
      {
        id: 'straighten_arm',
        name: 'Full Extension',
        description: 'Arm must straighten fully at the bottom of the movement (elbow angle >= 150°).',
        thresholdLabel: 'extended >= 150°',
        feedbackMessage: 'Straighten your arm a little more at the bottom.',
        severity: 'error',
      },
      {
        id: 'elbow_swing',
        name: 'Upper Arm Stability',
        description: 'Upper arm should not swing forward or backward during the curl (shoulder swing <= 35°).',
        thresholdLabel: 'max swing <= 35°',
        feedbackMessage: 'Keep your elbow by your side - do not swing the upper arm.',
        severity: 'error',
      },
      {
        id: 'too_fast',
        name: 'Controlled Tempo',
        description: 'Repetition duration must be at least 1.0 second to ensure safe concentric and eccentric control.',
        thresholdLabel: 'duration >= 1.0s',
        feedbackMessage: 'Slow down - take about 2 seconds for each rep.',
        severity: 'tip',
      },
    ],
    commonErrors: [
      'Swinging the torso or using momentum to lift the weight.',
      'Failing to straighten the elbow completely at the bottom.',
      'Drifting the elbow forward away from the side of the body.',
      'Performing reps too quickly without controlled eccentric lowering.',
    ],
    correctiveFeedback: {
      curl_higher: 'Curl higher - bring your hand closer to your shoulder.',
      straighten_arm: 'Straighten your arm a little more at the bottom.',
      elbow_swing: 'Keep your elbow by your side - do not swing the upper arm.',
      too_fast: 'Slow down - take about 2 seconds for each rep.',
      good_rep: 'Good rep!',
    },
    knownLimitations: [
      'Upper-arm swing detection requires hip visibility in the frame.',
      'Loose clothing around the elbow joint may introduce slight landmark jitter.',
    ],
    status: 'validated',
    unilateral: true,
  },
  {
    id: 'shoulder_flexion',
    name: 'Shoulder Flexion',
    category: 'upper_limb',
    targetBodyArea: 'Shoulder & Upper Arm',
    targetMuscles: ['Anterior deltoid', 'Supraspinatus', 'Coracobrachialis', 'Pectoralis major (clavicular)'],
    description: 'Controlled forward elevation of the arm through the sagittal plane up toward overhead flexion.',
    purpose: 'Improve glenohumeral mobility, rebuild overhead reaching capacity, and restore anterior shoulder motor control.',
    requiredEquipment: 'None (or light hand weight if clinically indicated)',
    difficulty: 'beginner',
    estimatedDurationMinutes: 10,
    startingPosition: 'Stand or sit tall with your arm resting straight down by your side, thumb pointing forward.',
    instructions: [
      'Keep your elbow straight and your core engaged.',
      'Raise your arm forward and upward in front of your body in a smooth, continuous arc.',
      'Lift toward shoulder level and overhead as high as comfortably possible without arching your back.',
      'Lower the arm with control along the same path back down to your side.',
    ],
    cameraPlacement: {
      recommendedView: 'side',
      distanceMeters: '2.0 - 2.5m',
      guidance: 'Position the camera at chest level perpendicular to the moving arm (sagittal side profile). Ensure the full arm can be seen from side-rest to full overhead reach.',
      requiredVisibleBodyParts: ['Shoulder', 'Elbow', 'Wrist', 'Hip'],
    },
    relevantLandmarks: ['hip', 'shoulder', 'elbow', 'wrist'],
    primaryAngleLabel: 'Shoulder flexion',
    secondaryAngleLabel: 'Torso lean',
    movementPhases: ['ready', 'raising', 'returning'],
    startCondition: 'Shoulder elevation angle rises past 45° from resting neutral.',
    completionCondition: 'Arm reaches >= 140° flexion, returns to <= 35°, with trunk lean staying <= 25°.',
    formRules: [
      {
        id: 'lift_higher',
        name: 'Overhead Elevation',
        description: 'Arm should achieve at least 140° elevation during the movement.',
        thresholdLabel: 'flexion >= 140°',
        feedbackMessage: 'Raise your arm higher toward shoulder or overhead level.',
        severity: 'error',
      },
      {
        id: 'lower_fully',
        name: 'Full Lowering',
        description: 'Arm must return completely to resting side position (<= 35°).',
        thresholdLabel: 'return <= 35°',
        feedbackMessage: 'Lower your arm all the way back down by your side.',
        severity: 'error',
      },
      {
        id: 'trunk_lean',
        name: 'Trunk Stability',
        description: 'Avoid hyperextending the spine or leaning backwards to compensate for shoulder tightness.',
        thresholdLabel: 'trunk lean <= 25°',
        feedbackMessage: 'Keep your torso upright - avoid leaning backwards.',
        severity: 'error',
      },
      {
        id: 'keep_arm_straight',
        name: 'Elbow Straightness',
        description: 'Elbow should remain extended during the raise (elbow angle >= 140°).',
        thresholdLabel: 'elbow >= 140°',
        feedbackMessage: 'Keep your elbow straight while lifting your arm.',
        severity: 'tip',
      },
      {
        id: 'too_fast',
        name: 'Controlled Tempo',
        description: 'Repetition duration must be at least 1.2 seconds.',
        thresholdLabel: 'duration >= 1.2s',
        feedbackMessage: 'Slow down - raise and lower smoothly with control.',
        severity: 'tip',
      },
    ],
    commonErrors: [
      'Arching the lower back or leaning backward to cheat elevation.',
      'Bending the elbow during the upward phase.',
      'Stopping short of full available range of motion.',
      'Allowing the arm to drop too quickly on the eccentric descent.',
    ],
    correctiveFeedback: {
      lift_higher: 'Raise your arm higher toward shoulder or overhead level.',
      lower_fully: 'Lower your arm all the way back down by your side.',
      trunk_lean: 'Keep your torso upright - avoid leaning backwards.',
      keep_arm_straight: 'Keep your elbow straight while lifting your arm.',
      too_fast: 'Slow down - raise and lower smoothly with control.',
      good_rep: 'Good rep!',
    },
    knownLimitations: [
      'Side view is required to measure true sagittal elevation without foreshortening.',
      'Severe kyphosis may shift baseline torso angles and should be factored into clinical targets.',
    ],
    status: 'validated',
    unilateral: true,
  },
  {
    id: 'shoulder_abduction',
    name: 'Shoulder Abduction',
    category: 'upper_limb',
    targetBodyArea: 'Shoulder & Upper Arm',
    targetMuscles: ['Lateral deltoid', 'Supraspinatus', 'Infraspinatus', 'Trapezius'],
    description: 'Raising the arm sideways away from the body in the coronal plane, returning under control.',
    purpose: 'Strengthen rotator cuff stabilizers, promote lateral deltoid activation, and improve coronal plane range of motion.',
    requiredEquipment: 'None (or light hand weight if clinically indicated)',
    difficulty: 'beginner',
    estimatedDurationMinutes: 10,
    startingPosition: 'Stand or sit upright facing the camera with your arm hanging naturally at your side.',
    instructions: [
      'Keep your arm straight with your palm facing inward or slightly forward.',
      'Raise your arm outward to the side away from your body in a wide arc.',
      'Lift toward shoulder height or overhead (aiming for 135°-170°).',
      'Slowly lower the arm back down to your side along the same lateral path.',
    ],
    cameraPlacement: {
      recommendedView: 'front',
      distanceMeters: '2.0 - 3.0m',
      guidance: 'Position the camera directly in front of you. Ensure both shoulders, hips, and the moving arm from side to overhead are fully visible.',
      requiredVisibleBodyParts: ['Shoulder', 'Elbow', 'Wrist', 'Hip'],
    },
    relevantLandmarks: ['hip', 'shoulder', 'elbow', 'wrist'],
    primaryAngleLabel: 'Shoulder abduction',
    secondaryAngleLabel: 'Elbow angle',
    movementPhases: ['ready', 'abducting', 'returning'],
    startCondition: 'Arm elevation angle increases past 45° sideways from side resting position.',
    completionCondition: 'Arm reaches >= 135° abduction, returns to <= 40°, keeping elbow straight (>= 140°).',
    formRules: [
      {
        id: 'raise_higher',
        name: 'Lateral Elevation',
        description: 'Arm should achieve at least 135° abduction.',
        thresholdLabel: 'abduction >= 135°',
        feedbackMessage: 'Raise your arm higher out to the side toward shoulder or overhead level.',
        severity: 'error',
      },
      {
        id: 'lower_fully',
        name: 'Full Lowering',
        description: 'Arm must return fully back to the side of the body (<= 40°).',
        thresholdLabel: 'return <= 40°',
        feedbackMessage: 'Lower your arm all the way back down to your side.',
        severity: 'error',
      },
      {
        id: 'keep_arm_straight',
        name: 'Straight Arm',
        description: 'Elbow must stay straight during abduction (elbow angle >= 140°).',
        thresholdLabel: 'elbow >= 140°',
        feedbackMessage: 'Keep your arm straight - avoid bending your elbow.',
        severity: 'error',
      },
      {
        id: 'keep_trunk_still',
        name: 'Lateral Trunk Posture',
        description: 'Avoid tilting your torso sideways to swing the arm up.',
        thresholdLabel: 'trunk tilt <= 20°',
        feedbackMessage: 'Keep your upper body upright without tilting sideways.',
        severity: 'error',
      },
      {
        id: 'too_fast',
        name: 'Controlled Tempo',
        description: 'Repetition duration must be at least 1.2 seconds.',
        thresholdLabel: 'duration >= 1.2s',
        feedbackMessage: 'Slow down - maintain a smooth, steady cadence.',
        severity: 'tip',
      },
    ],
    commonErrors: [
      'Tilting the spine laterally to the opposite side to assist elevation.',
      'Bending the elbow into a modified curl or shoulder press.',
      'Shrugging the shoulder excessively before initiating arm elevation.',
    ],
    correctiveFeedback: {
      raise_higher: 'Raise your arm higher out to the side toward shoulder or overhead level.',
      lower_fully: 'Lower your arm all the way back down to your side.',
      keep_arm_straight: 'Keep your arm straight - avoid bending your elbow.',
      keep_trunk_still: 'Keep your upper body upright without tilting sideways.',
      too_fast: 'Slow down - maintain a smooth, steady cadence.',
      good_rep: 'Good rep!',
    },
    knownLimitations: [
      'Requires wide camera framing to keep the extended arm within the camera bounds at full abduction.',
    ],
    status: 'validated',
    unilateral: true,
  },
  {
    id: 'knee_extension',
    name: 'Seated Knee Extension',
    category: 'lower_limb',
    targetBodyArea: 'Knee & Thigh',
    targetMuscles: ['Quadriceps femoris (Rectus femoris, Vastus lateralis, Vastus medialis, Vastus intermedius)'],
    description: 'Seated open-kinetic chain knee extension straightening the knee from 90° flexion to terminal extension.',
    purpose: 'Strengthen the quadriceps complex, restore terminal knee extension, and aid post-operative knee recovery.',
    requiredEquipment: 'Sturdy chair or bench high enough to allow the lower leg to hang freely',
    difficulty: 'beginner',
    estimatedDurationMinutes: 10,
    startingPosition: 'Sit tall on a sturdy chair with back supported and knees bent at approximately 90 degrees.',
    instructions: [
      'Keep your thighs firmly seated on the chair surface.',
      'Smoothly kick your lower leg forward and upward until your knee is completely straight.',
      'Hold terminal knee extension for a full second, tightening your thigh muscles.',
      'Lower your foot under steady control back to the 90-degree resting position.',
    ],
    cameraPlacement: {
      recommendedView: 'side',
      distanceMeters: '2.0 - 2.5m',
      guidance: 'Position the camera at seat height perpendicular to the side of the chair. Ensure the hip, knee, and ankle of the active leg are in clear view throughout the kick.',
      requiredVisibleBodyParts: ['Hip', 'Knee', 'Ankle'],
    },
    relevantLandmarks: ['hip', 'knee', 'ankle'],
    primaryAngleLabel: 'Knee angle',
    secondaryAngleLabel: 'Thigh stability',
    movementPhases: ['ready', 'extending', 'returning'],
    startCondition: 'Knee angle opens past 115° from seated 90° resting position.',
    completionCondition: 'Knee extends to >= 160°, returns back to <= 105° seated position.',
    formRules: [
      {
        id: 'extend_further',
        name: 'Terminal Extension',
        description: 'Knee must straighten fully to at least 160° (approaching 180°).',
        thresholdLabel: 'extended >= 160°',
        feedbackMessage: 'Straighten your knee more completely at the top of the kick.',
        severity: 'error',
      },
      {
        id: 'bend_knee_return',
        name: 'Full Lowering',
        description: 'Lower leg must return back to the seated 90° position (<= 105°).',
        thresholdLabel: 'return <= 105°',
        feedbackMessage: 'Lower your foot all the way back down to the 90-degree position.',
        severity: 'error',
      },
      {
        id: 'too_fast',
        name: 'Controlled Tempo',
        description: 'Repetition duration must be at least 1.2 seconds.',
        thresholdLabel: 'duration >= 1.2s',
        feedbackMessage: 'Slow down - hold briefly at the top and lower gently.',
        severity: 'tip',
      },
    ],
    commonErrors: [
      'Stopping before achieving terminal knee extension.',
      'Slumping or leaning backward in the chair during the kick.',
      'Letting the foot drop rapidly without eccentric quadriceps control.',
    ],
    correctiveFeedback: {
      extend_further: 'Straighten your knee more completely at the top of the kick.',
      bend_knee_return: 'Lower your foot all the way back down to the 90-degree position.',
      too_fast: 'Slow down - hold briefly at the top and lower gently.',
      good_rep: 'Good rep!',
    },
    knownLimitations: [
      'Chair armrests or baggy pants can occlude the hip or knee landmark if camera angle is oblique.',
    ],
    status: 'validated',
    unilateral: true,
  },
  {
    id: 'straight_leg_raise',
    name: 'Straight Leg Raise (SLR)',
    category: 'lower_limb',
    targetBodyArea: 'Hip & Lower Body',
    targetMuscles: ['Rectus femoris', 'Iliopsoas', 'Tensor fasciae latae', 'Core abdominal stabilizers'],
    description: 'Supine active straight leg lift maintaining knee extension while elevating the limb to approximately 45 degrees.',
    purpose: 'Activate anterior hip flexors and quadriceps without loading the knee joint, common in early knee/hip rehab.',
    requiredEquipment: 'Exercise mat or firm flat surface',
    difficulty: 'intermediate',
    estimatedDurationMinutes: 12,
    startingPosition: 'Lie flat on your back on a mat with your legs extended straight and arms resting at your sides.',
    instructions: [
      'Flex your foot upward and lock your knee completely straight.',
      'Engage your abdominal muscles and lift the leg smoothly off the mat.',
      'Elevate the limb to about 45 degrees (around 12-18 inches above the floor).',
      'Pause for one second, then lower the leg slowly back to the surface.',
    ],
    cameraPlacement: {
      recommendedView: 'side',
      distanceMeters: '2.5 - 3.0m',
      guidance: 'Place the camera close to mat level or low tripod height with a broad side profile view showing shoulder, hip, knee, and ankle along the mat.',
      requiredVisibleBodyParts: ['Shoulder', 'Hip', 'Knee', 'Ankle'],
    },
    relevantLandmarks: ['shoulder', 'hip', 'knee', 'ankle'],
    primaryAngleLabel: 'Hip lift angle',
    secondaryAngleLabel: 'Knee angle',
    movementPhases: ['ready', 'lifting', 'returning'],
    startCondition: 'Leg lifts upward, hip angle decreases below 160° from resting flat (180°).',
    completionCondition: 'Leg reaches hip angle <= 135° (~45° lift), returns flat (>= 165°), keeping knee locked straight (>= 155°).',
    formRules: [
      {
        id: 'lift_higher',
        name: 'Target Elevation',
        description: 'Leg should lift to approximately 45 degrees (hip angle <= 135°).',
        thresholdLabel: 'hip lift <= 135°',
        feedbackMessage: 'Lift your leg higher, aiming for approximately 45 degrees off the floor.',
        severity: 'error',
      },
      {
        id: 'keep_knee_straight',
        name: 'Locked Knee',
        description: 'Knee must remain locked straight throughout the entire lift (knee angle >= 155°).',
        thresholdLabel: 'knee >= 155°',
        feedbackMessage: 'Keep your knee completely straight throughout the raise.',
        severity: 'error',
      },
      {
        id: 'lower_completely',
        name: 'Full Return',
        description: 'Leg must return completely to resting surface (hip angle >= 165°).',
        thresholdLabel: 'return >= 165°',
        feedbackMessage: 'Lower your leg all the way back down to the floor between reps.',
        severity: 'error',
      },
      {
        id: 'too_fast',
        name: 'Controlled Tempo',
        description: 'Repetition duration must be at least 1.2 seconds.',
        thresholdLabel: 'duration >= 1.2s',
        feedbackMessage: 'Slow down - maintain control when lifting and lowering.',
        severity: 'tip',
      },
    ],
    commonErrors: [
      'Bending the knee during the lift, turning it into a knee flexion exercise.',
      'Lifting the leg too high beyond 45-50 degrees, causing pelvic tilt.',
      'Dropping the leg abruptly onto the floor.',
    ],
    correctiveFeedback: {
      lift_higher: 'Lift your leg higher, aiming for approximately 45 degrees off the floor.',
      keep_knee_straight: 'Keep your knee completely straight throughout the raise.',
      lower_completely: 'Lower your leg all the way back down to the floor between reps.',
      too_fast: 'Slow down - maintain control when lifting and lowering.',
      good_rep: 'Good rep!',
    },
    knownLimitations: [
      'Requires floor-level or low-angle camera placement so the whole body is visible in supine position.',
    ],
    status: 'validated',
    unilateral: true,
  },
  {
    id: 'sit_to_stand',
    name: 'Sit-to-Stand',
    category: 'functional',
    targetBodyArea: 'Lower Body & Functional Balance',
    targetMuscles: ['Gluteus maximus', 'Quadriceps femoris', 'Hamstrings', 'Core & spinal extensors'],
    description: 'Transitioning from a seated position to fully standing upright and returning under control to the chair.',
    purpose: 'Assess and build functional lower-limb power, transfer independence, and bilateral balance control.',
    requiredEquipment: 'Standard stable chair without wheels (seat height ~45 cm)',
    difficulty: 'intermediate',
    estimatedDurationMinutes: 10,
    startingPosition: 'Sit toward the front edge of the chair, feet shoulder-width apart flat on the floor, arms crossed over chest.',
    instructions: [
      'Keep your chest up and lean forward slightly from your hips.',
      'Drive through your heels to rise smoothly to a tall standing posture.',
      'Fully extend both your hips and knees at the top of the movement.',
      'Control your descent by pushing your hips back and bending your knees to sit gently into the chair.',
    ],
    cameraPlacement: {
      recommendedView: 'side',
      distanceMeters: '2.5 - 3.5m',
      guidance: 'Place the camera at waist height at a 45-degree or side angle. Ensure the participant from head to feet is fully in frame during both seated and standing phases.',
      requiredVisibleBodyParts: ['Shoulder', 'Hip', 'Knee', 'Ankle'],
    },
    relevantLandmarks: ['shoulder', 'hip', 'knee', 'ankle'],
    primaryAngleLabel: 'Knee angle',
    secondaryAngleLabel: 'Hip angle',
    movementPhases: ['ready', 'standing_up', 'sitting_down'],
    startCondition: 'Both knee and hip angles extend past 115° as the participant rises.',
    completionCondition: 'Full standing posture reached (knee >= 160° and hip >= 160°), and full return to chair (knee <= 105° and hip <= 105°).',
    formRules: [
      {
        id: 'stand_tall',
        name: 'Full Standing Posture',
        description: 'Participant must achieve complete hip and knee extension (>= 160°).',
        thresholdLabel: 'stand >= 160°',
        feedbackMessage: 'Stand up fully straight before sitting back down.',
        severity: 'error',
      },
      {
        id: 'sit_back_down',
        name: 'Full Seated Return',
        description: 'Participant must sit all the way back down into the chair (knee and hip <= 105°).',
        thresholdLabel: 'seated <= 105°',
        feedbackMessage: 'Sit all the way down into the chair between reps.',
        severity: 'error',
      },
      {
        id: 'control_tempo',
        name: 'Controlled Cadence',
        description: 'Repetition duration must be at least 1.5 seconds to prevent plumping or bouncing.',
        thresholdLabel: 'duration >= 1.5s',
        feedbackMessage: 'Control your pace - do not rush standing up or dropping down.',
        severity: 'tip',
      },
    ],
    commonErrors: [
      'Incomplete standing posture (remaining partially hunched or hips bent).',
      'Plumping or dropping heavily into the seat on return.',
      'Using hands on knees to push up (if arms are intended to be crossed).',
    ],
    correctiveFeedback: {
      stand_tall: 'Stand up fully straight before sitting back down.',
      sit_back_down: 'Sit all the way down into the chair between reps.',
      control_tempo: 'Control your pace - do not rush standing up or dropping down.',
      good_rep: 'Good rep!',
    },
    knownLimitations: [
      'Camera must be set far enough back to keep the participant in frame both seated and standing.',
    ],
    status: 'validated',
    unilateral: false,
  },
  {
    id: 'heel_raise',
    name: 'Standing Heel Raise',
    category: 'lower_limb',
    targetBodyArea: 'Calves & Ankles',
    targetMuscles: ['Gastrocnemius', 'Soleus', 'Tibialis posterior', 'Peroneus longus'],
    description: 'Bilateral or unilateral standing plantarflexion lifting heels off the floor onto the balls of the feet.',
    purpose: 'Strengthen the triceps surae, improve ankle push-off mechanics, and support Achilles tendon rehabilitation.',
    requiredEquipment: 'Wall or sturdy chair for light fingertip balance',
    difficulty: 'beginner',
    estimatedDurationMinutes: 10,
    startingPosition: 'Stand upright with feet hip-width apart, knees straight, and fingertips resting lightly against a wall or chair for balance.',
    instructions: [
      'Keep your knees completely straight and your body tall.',
      'Push down through the balls of both feet to elevate your heels as high as possible.',
      'Pause at peak elevation for one second.',
      'Lower your heels back down in a controlled motion until they touch the floor.',
    ],
    cameraPlacement: {
      recommendedView: 'side',
      distanceMeters: '2.0 - 2.5m',
      guidance: 'Position the camera at calf height at a 45-degree or side angle so lower legs, ankles, heels, and feet are clearly visible without occlusion.',
      requiredVisibleBodyParts: ['Knee', 'Ankle', 'Heel', 'Foot'],
    },
    relevantLandmarks: ['knee', 'ankle', 'heel', 'footIndex'],
    primaryAngleLabel: 'Heel lift ratio',
    secondaryAngleLabel: 'Knee angle',
    movementPhases: ['ready', 'raising', 'lowering'],
    startCondition: 'Heel elevates upward relative to toe (lift ratio > 0.15).',
    completionCondition: 'Heel achieves peak elevation (ratio >= 0.25), returns flat to floor (ratio <= 0.10), and knees stay straight (>= 150°).',
    formRules: [
      {
        id: 'lift_higher',
        name: 'Peak Plantarflexion',
        description: 'Heels must push up onto the balls of the feet to at least ratio 0.25.',
        thresholdLabel: 'lift >= 0.25',
        feedbackMessage: 'Push higher onto the balls of your feet for full calf contraction.',
        severity: 'error',
      },
      {
        id: 'keep_knees_straight',
        name: 'Straight Knees',
        description: 'Knees must remain straight during the lift to target the gastrocnemius (knee >= 150°).',
        thresholdLabel: 'knee >= 150°',
        feedbackMessage: 'Keep your knees straight - lift through your calves.',
        severity: 'error',
      },
      {
        id: 'lower_heels',
        name: 'Full Floor Contact',
        description: 'Heels must touch fully back down before initiating the next repetition.',
        thresholdLabel: 'return <= 0.10',
        feedbackMessage: 'Lower your heels completely to the floor between reps.',
        severity: 'error',
      },
      {
        id: 'too_fast',
        name: 'Controlled Tempo',
        description: 'Repetition duration must be at least 1.0 second.',
        thresholdLabel: 'duration >= 1.0s',
        feedbackMessage: 'Slow down - lift smoothly and lower with control.',
        severity: 'tip',
      },
    ],
    commonErrors: [
      'Bending the knees instead of elevating through the ankles.',
      'Bouncing rapidly at the bottom rather than settling onto flat feet.',
      'Insufficient height on the balls of the feet.',
    ],
    correctiveFeedback: {
      lift_higher: 'Push higher onto the balls of your feet for full calf contraction.',
      keep_knees_straight: 'Keep your knees straight - lift through your calves.',
      lower_heels: 'Lower your heels completely to the floor between reps.',
      too_fast: 'Slow down - lift smoothly and lower with control.',
      good_rep: 'Good rep!',
    },
    knownLimitations: [
      'Camera must be low enough to capture feet and floor contact clearly.',
      'Shoes with thick rigid soles may reduce apparent heel excursion.',
    ],
    status: 'validated',
    unilateral: false,
  },
]

export function getExerciseById(id: string): ExerciseCatalogEntry | undefined {
  const norm = id.toLowerCase().replace(/-/g, '_')
  return EXERCISE_CATALOG.find((e) => e.id === norm || e.id.replace(/_/g, '-') === id.toLowerCase())
}
