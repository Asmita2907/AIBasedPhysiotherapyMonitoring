-- Seed initial exercises
insert into public.exercises (name, description, target_body_area, starting_position, instructions, required_landmarks, evaluation_config, safety_instructions, difficulty_level, estimated_duration_minutes) values
(
  'Bicep Curl',
  'Strengthen your biceps with controlled arm movements. This exercise targets the front of your upper arm and helps with everyday lifting tasks.',
  'Arms (Biceps)',
  'Stand with feet shoulder-width apart. Hold a weight in one hand, arm straight down by your side, palm facing forward.',
  array[
    'Keep your upper arm still and elbow close to your side',
    'Bend your elbow to curl the weight up toward your shoulder',
    'Pause briefly at the top, squeezing your bicep',
    'Slowly lower the weight back to starting position',
    'Fully extend your arm at the bottom'
  ],
  array['left_shoulder', 'left_elbow', 'left_wrist', 'left_hip', 'right_shoulder', 'right_elbow', 'right_wrist', 'right_hip'],
  '{
    "extendedAngle": 130,
    "curledAngle": 80,
    "startAngle": 125,
    "minCountAngle": 95,
    "maxShoulderSwing": 50,
    "minRepDurationMs": 500,
    "minVisibility": 0.3,
    "settleMs": 100,
    "lostTrackingMs": 3000
  }'::jsonb,
  array[
    'Start with light weights or no weights',
    'Keep your back straight and core engaged',
    'Don''t swing your body - keep upper arm still',
    'Stop if you feel pain',
    'Breathe naturally - exhale when lifting'
  ],
  'beginner',
  10
),
(
  'Shoulder Press',
  'Build shoulder strength and improve posture. This exercise targets the deltoid muscles and helps with overhead movements.',
  'Shoulders (Deltoids)',
  'Stand with feet shoulder-width apart. Hold weights at shoulder height, palms facing forward or slightly inward.',
  array[
    'Keep your core engaged and back straight',
    'Press the weights upward until arms are fully extended',
    'Pause briefly at the top',
    'Slowly lower the weights back to shoulder height',
    'Avoid arching your back'
  ],
  array['left_shoulder', 'left_elbow', 'left_wrist', 'right_shoulder', 'right_elbow', 'right_wrist'],
  '{
    "exerciseType": "shoulder_press",
    "extendedAngle": 170,
    "pressedAngle": 90,
    "startAngle": 100,
    "minCountAngle": 80,
    "minRepDurationMs": 600,
    "minVisibility": 0.4,
    "settleMs": 150
  }'::jsonb,
  array[
    'Start with light weights',
    'Don''t lock your elbows at the top',
    'Keep movements controlled',
    'Avoid shrugging your shoulders',
    'Stop if you feel pain in shoulders'
  ],
  'intermediate',
  12
),
(
  'Squat',
  'Strengthen your legs and improve lower body mobility. This exercise targets quadriceps, hamstrings, and glutes.',
  'Legs (Quadriceps, Hamstrings, Glutes)',
  'Stand with feet shoulder-width apart or slightly wider. Keep chest up and core engaged.',
  array[
    'Initiate the movement by pushing hips back',
    'Lower your body as if sitting in a chair',
    'Keep knees tracking over toes',
    'Lower until thighs are parallel to ground or as far as comfortable',
    'Push through heels to return to standing'
  ],
  array['left_hip', 'left_knee', 'left_ankle', 'right_hip', 'right_knee', 'right_ankle'],
  '{
    "exerciseType": "squat",
    "standingAngle": 170,
    "squatAngle": 90,
    "startAngle": 160,
    "minCountAngle": 130,
    "minRepDurationMs": 800,
    "minVisibility": 0.4,
    "settleMs": 200
  }'::jsonb,
  array[
    'Start with bodyweight only',
    'Keep weight on heels',
    'Don''t let knees cave inward',
    'Keep chest up throughout',
    'Stop if you feel knee pain'
  ],
  'beginner',
  15
),
(
  'Wall Push-up',
  'Gentle chest and arm strengthening exercise. Good for beginners or those working on building upper body strength.',
  'Chest and Arms (Pectorals, Triceps)',
  'Stand arm-length away from a wall. Place hands on wall at shoulder height, slightly wider than shoulder-width.',
  array[
    'Keep body in a straight line from head to heels',
    'Bend elbows to lower chest toward wall',
    'Keep elbows at about 45-degree angle from body',
    'Push back to starting position',
    'Maintain control throughout'
  ],
  array['left_shoulder', 'left_elbow', 'left_wrist', 'right_shoulder', 'right_elbow', 'right_wrist'],
  '{
    "exerciseType": "wall_pushup",
    "extendedAngle": 170,
    "bentAngle": 90,
    "startAngle": 160,
    "minCountAngle": 130,
    "minRepDurationMs": 600,
    "minVisibility": 0.4,
    "settleMs": 150
  }'::jsonb,
  array[
    'Start with proper form over speed',
    'Keep core engaged',
    'Don''t let hips sag or pike',
    'Breathe naturally',
    'Stop if you feel shoulder pain'
  ],
  'beginner',
  8
);
