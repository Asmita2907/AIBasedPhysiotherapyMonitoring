import { useState } from 'react'
import { useNavigate, useParams, useLocation, Link } from 'react-router-dom'
import {
  Dumbbell,
  Target,
  AlertTriangle,
  CheckCircle,
  Video,
  Info,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import Badge from '../components/ui/Badge'
import { getExerciseDefinition, normalizeExerciseId } from '../exercise/registry'
import type { Side } from '../exercise/types'

export default function ExerciseInstructions() {
  const navigate = useNavigate()
  const params = useParams<{ exerciseId?: string }>()
  const location = useLocation()

  const stateConfig = location.state as {
    repCount?: number
    side?: Side
    notes?: string
    targetSets?: number
  } | null

  const exerciseId = normalizeExerciseId(params.exerciseId || 'bicep_curl')
  const exercise = getExerciseDefinition(exerciseId)

  const [repCount, setRepCount] = useState<number>(stateConfig?.repCount || 10)
  const [side, setSide] = useState<Side>(stateConfig?.side || 'right')

  const handleStart = () => {
    navigate(`/exercise/${exercise.id}`, {
      state: {
        repCount,
        side,
        exerciseId: exercise.id,
      },
    })
  }

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      {/* Top Header */}
      <div className="mb-6 flex items-center justify-between">
        <Link
          to="/dashboard"
          className="text-xs font-semibold text-[#64756E] hover:text-[#172B26] inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
        </Link>
        <Badge variant={exercise.status === 'validated' ? 'success' : 'mint'} size="sm">
          {exercise.status === 'validated' ? 'AI Validated Movement' : 'Clinical Protocol'}
        </Badge>
      </div>

      {stateConfig?.notes && (
        <div className="mb-6 p-4 bg-[#FEF7ED] border border-[#B7791F]/25 rounded-xl flex items-start gap-3">
          <Info className="w-5 h-5 text-[#B7791F] shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-bold text-[#B7791F] uppercase tracking-wider">
              Physiotherapist Prescription Notes:
            </p>
            <p className="text-xs sm:text-sm text-[#172B26] mt-0.5 italic">"{stateConfig.notes}"</p>
            {stateConfig.targetSets && (
              <p className="text-xs text-[#176B52] font-semibold mt-1">
                Prescribed Target: {stateConfig.targetSets} sets &times; {repCount} reps
              </p>
            )}
          </div>
        </div>
      )}

      <Card variant="elevated" className="p-7 sm:p-9 mb-6">
        <div className="flex items-center gap-4 mb-6">
          <div className="w-14 h-14 rounded-2xl bg-[#F2F8F5] border border-[#C3DFD5] flex items-center justify-center text-[#176B52] shrink-0">
            <Dumbbell className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#172B26]">{exercise.name}</h1>
            <p className="text-xs sm:text-sm text-[#64756E] mt-0.5">{exercise.description}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className="bg-[#FAFDFB] p-3.5 rounded-xl border border-[#DFE8E2]">
            <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider flex items-center gap-1.5 mb-1">
              <Target className="w-3.5 h-3.5 text-[#176B52]" /> Target Muscles
            </span>
            <p className="text-xs font-semibold text-[#172B26]">{exercise.targetMuscles.join(', ')}</p>
          </div>
          <div className="bg-[#FAFDFB] p-3.5 rounded-xl border border-[#DFE8E2]">
            <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider flex items-center gap-1.5 mb-1">
              <CheckCircle className="w-3.5 h-3.5 text-[#23845D]" /> Difficulty
            </span>
            <p className="text-xs font-semibold text-[#172B26] capitalize">{exercise.difficulty}</p>
          </div>
          <div className="bg-[#FAFDFB] p-3.5 rounded-xl border border-[#DFE8E2]">
            <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider flex items-center gap-1.5 mb-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#238A83]" /> Equipment Needed
            </span>
            <p className="text-xs font-semibold text-[#172B26]">{exercise.requiredEquipment}</p>
          </div>
        </div>

        {/* Camera Setup Guideline Box */}
        <div className="bg-[#F2F8F5] border border-[#C3DFD5] rounded-xl p-5 mb-8">
          <div className="flex items-center gap-2 mb-2">
            <Video className="w-4 h-4 text-[#176B52]" />
            <h3 className="text-xs font-bold text-[#176B52] uppercase tracking-wider">
              Camera Alignment Guideline
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-[#172B26] mb-3 leading-relaxed">
            {exercise.cameraPlacement.guidance}
          </p>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="bg-white px-2.5 py-1 rounded-md border border-[#C3DFD5] text-[#176B52] font-mono font-bold">
              VIEW: {exercise.cameraPlacement.recommendedView.toUpperCase()}
            </span>
            <span className="bg-white px-2.5 py-1 rounded-md border border-[#C3DFD5] text-[#64756E]">
              Distance: {exercise.cameraPlacement.distanceMeters}
            </span>
            <span className="bg-white px-2.5 py-1 rounded-md border border-[#C3DFD5] text-[#64756E]">
              Visible Joints: {exercise.cameraPlacement.requiredVisibleBodyParts.join(', ')}
            </span>
          </div>
        </div>

        {/* Starting Position */}
        <div className="mb-8">
          <h3 className="text-sm font-bold text-[#172B26] uppercase tracking-wider mb-2">Starting Position</h3>
          <p className="text-xs sm:text-sm text-[#172B26] bg-[#FAFDFB] border border-[#DFE8E2] rounded-xl p-4 leading-relaxed">
            {exercise.startingPosition}
          </p>
        </div>

        {/* Step-by-Step Instructions */}
        <div className="mb-8">
          <h3 className="text-sm font-bold text-[#172B26] uppercase tracking-wider mb-4">Step-by-Step Execution</h3>
          <ol className="space-y-3">
            {exercise.instructions.map((step, idx) => (
              <li key={idx} className="flex gap-3.5">
                <div className="w-7 h-7 bg-[#176B52] text-white rounded-full flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 shadow-xs">
                  {idx + 1}
                </div>
                <p className="text-xs sm:text-sm text-[#172B26] leading-relaxed pt-0.5">{step}</p>
              </li>
            ))}
          </ol>
        </div>

        {/* Form Rules & Common Errors */}
        <div className="grid md:grid-cols-2 gap-4 mb-8">
          <div className="bg-[#EAF5EE] border border-[#23845D]/20 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2 text-xs font-bold text-[#23845D] uppercase tracking-wider">
              <CheckCircle className="w-4 h-4 text-[#23845D]" /> AI Form Evaluation
            </div>
            <ul className="text-xs text-[#172B26] space-y-1.5 leading-relaxed">
              {exercise.formRules.map((rule) => (
                <li key={rule.id}>
                  &bull; <strong>{rule.name}:</strong> {rule.description}
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-[#FEF7ED] border border-[#B7791F]/25 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2 text-xs font-bold text-[#B7791F] uppercase tracking-wider">
              <AlertTriangle className="w-4 h-4 text-[#B7791F]" /> Common Errors to Avoid
            </div>
            <ul className="text-xs text-[#172B26] space-y-1.5 leading-relaxed">
              {exercise.commonErrors.map((err, idx) => (
                <li key={idx}>&bull; {err}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Configuration Setup Form */}
        <div className="border-t border-[#DFE8E2] pt-6">
          <h3 className="text-sm font-bold text-[#172B26] uppercase tracking-wider mb-4">Session Target Configuration</h3>
          <div className="grid sm:grid-cols-2 gap-6 mb-6">
            <div>
              <Input
                label="Target Repetitions"
                inputType="number"
                min={1}
                max={50}
                value={repCount}
                onChange={(e) => setRepCount(Math.max(1, parseInt(e.target.value) || 1))}
                placeholder="Number of reps"
                helperText="Recommended: 10–15 repetitions per clinical set"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-[#172B26]">
                {exercise.unilateral ? 'Active Limb / Side' : 'Viewing Profile'}
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSide('right')}
                  className={`p-2.5 rounded-lg border text-xs font-bold transition-colors ${
                    side === 'right'
                      ? 'border-[#176B52] bg-[#F2F8F5] text-[#176B52]'
                      : 'border-[#DFE8E2] bg-white text-[#64756E] hover:bg-[#FAFDFB]'
                  }`}
                >
                  Right {exercise.unilateral ? 'Side' : 'View'}
                </button>
                <button
                  type="button"
                  onClick={() => setSide('left')}
                  className={`p-2.5 rounded-lg border text-xs font-bold transition-colors ${
                    side === 'left'
                      ? 'border-[#176B52] bg-[#F2F8F5] text-[#176B52]'
                      : 'border-[#DFE8E2] bg-white text-[#64756E] hover:bg-[#FAFDFB]'
                  }`}
                >
                  Left {exercise.unilateral ? 'Side' : 'View'}
                </button>
              </div>
              <p className="text-[11px] text-[#64756E]">The camera tracker will analyze this side</p>
            </div>
          </div>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={handleStart}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Start {exercise.name} Exercise &rarr;
          </Button>
        </div>
      </Card>
    </div>
  )
}
