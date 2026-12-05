import { useEffect, useState } from 'react'
import { useNavigate, Navigate, Link } from 'react-router-dom'
import { User, Stethoscope, ArrowRight, ArrowLeft, Activity, Check } from 'lucide-react'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import Badge from '../components/ui/Badge'
import { useAuth } from '../auth/AuthContext'
import { backend, type Role, type RegistrationDetails, type PhysiotherapistDirectoryEntry } from '../data'

type UiRole = 'patient' | 'physiotherapist'

function toBackendRole(role: UiRole): Role {
  return role === 'physiotherapist' ? 'physio' : 'patient'
}

export default function RegistrationPage() {
  const { profile, signUp } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState<'basic' | 'role-select' | 'patient-details' | 'physio-details' | 'confirm'>(
    'basic'
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [physiotherapists, setPhysiotherapists] = useState<PhysiotherapistDirectoryEntry[]>([])
  const [loadingPhysios, setLoadingPhysios] = useState(false)
  const [selectedPhysioId, setSelectedPhysioId] = useState('')

  // Basic info
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // Role
  const [role, setRole] = useState<UiRole>('patient')

  // Patient details
  const [injuryLocation, setInjuryLocation] = useState('')
  const [injuryType, setInjuryType] = useState('')
  const [description, setDescription] = useState('')
  const [duration, setDuration] = useState('')
  const [movementLimitations, setMovementLimitations] = useState('')

  // Physio details
  const [qualification, setQualification] = useState('')
  const [specialization, setSpecialization] = useState('')
  const [experienceYears, setExperienceYears] = useState('')
  const [biography, setBiography] = useState('')
  const [registration, setRegistration] = useState('')

  useEffect(() => {
    if (step !== 'patient-details') return
    setLoadingPhysios(true)
    backend.listAvailablePhysiotherapists()
      .then((items) => {
        setPhysiotherapists(items)
        if (items.length) setSelectedPhysioId((current) => current || items[0].id)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load physiotherapists.'))
      .finally(() => setLoadingPhysios(false))
  }, [step])

  if (profile) {
    return <Navigate to={profile.role === 'physio' ? '/physio-dashboard' : '/dashboard'} replace />
  }

  const handleBasicSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!fullName || !email || !password || !confirmPassword) {
      setError('Please fill in all required fields.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setStep('role-select')
  }

  const handleRoleSelect = (selectedRole: UiRole) => {
    setRole(selectedRole)
    setStep(selectedRole === 'patient' ? 'patient-details' : 'physio-details')
  }

  const handlePatientSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!injuryLocation || !injuryType || !description || !duration || !selectedPhysioId) {
      setError('Please fill in all required injury details and select an assigned physiotherapist.')
      return
    }

    setStep('confirm')
  }

  const handlePhysioSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!qualification || !specialization || !experienceYears) {
      setError('Please fill in all required professional credentials.')
      return
    }

    setStep('confirm')
  }

  const handleFinalSubmit = async () => {
    setLoading(true)
    setError('')

    try {
      const backendRole = toBackendRole(role)
      const details: RegistrationDetails = role === 'patient'
        ? {
            patientDetails: {
              injuryLocation,
              injuryType,
              description,
              duration,
              movementLimitations,
              selectedPhysioId,
            }
          }
        : {
            physioDetails: {
              qualification,
              specialization,
              experienceYears,
              biography,
              registration,
            }
          }

      const result = await signUp(email, password, fullName, backendRole, details)

      if (result.needsConfirmation) {
        navigate('/verify-otp', { state: { email: email.trim().toLowerCase() } })
      } else {
        navigate(backendRole === 'physio' ? '/physio-dashboard' : '/dashboard', { replace: true })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const stepIndex =
    step === 'basic' ? 1 : step === 'role-select' ? 2 : step === 'patient-details' || step === 'physio-details' ? 3 : 4

  return (
    <div className="min-h-screen bg-[#F7F9F8] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        {/* Top Header */}
        <div className="flex items-center justify-between mb-8">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F2F8F5] border border-[#C3DFD5] flex items-center justify-center text-[#176B52] shadow-sm">
              <Activity className="w-5 h-5 stroke-[2.2]" />
            </div>
            <span className="text-xl font-bold tracking-tight text-[#176B52]">
              Physio<span className="text-[#238A83]">Sense</span>
            </span>
          </Link>
          <Link
            to="/login"
            className="text-xs sm:text-sm font-semibold text-[#176B52] hover:text-[#125541] transition-colors"
          >
            Already have an account? Sign In
          </Link>
        </div>

        {/* Stepper Progress Bar */}
        <div className="mb-8 bg-white p-4 rounded-xl border border-[#DFE8E2] shadow-sm">
          <div className="grid grid-cols-4 gap-2">
            {[
              { num: 1, label: 'Account' },
              { num: 2, label: 'Role' },
              { num: 3, label: 'Profile' },
              { num: 4, label: 'Review' },
            ].map((s) => {
              const isCurrent = stepIndex === s.num
              const isComplete = stepIndex > s.num
              return (
                <div key={s.num} className="flex flex-col items-center text-center">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-200 ${
                      isCurrent
                        ? 'bg-[#176B52] text-white ring-4 ring-[#176B52]/15'
                        : isComplete
                        ? 'bg-[#23845D] text-white'
                        : 'bg-[#F2F8F5] text-[#64756E] border border-[#DFE8E2]'
                    }`}
                  >
                    {isComplete ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : s.num}
                  </div>
                  <span
                    className={`mt-1.5 text-[11px] font-semibold hidden sm:block ${
                      isCurrent ? 'text-[#176B52]' : isComplete ? 'text-[#172B26]' : 'text-[#64756E]'
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        <Card variant="elevated" className="p-7 sm:p-9">
          {/* Step 1: Basic Credentials */}
          {step === 'basic' && (
            <div>
              <div className="mb-6">
                <h1 className="text-2xl font-bold text-[#172B26]">Create Your Account</h1>
                <p className="text-sm text-[#64756E] mt-1">
                  Start your clinical physiotherapy journey with secure credentials.
                </p>
              </div>

              {error && (
                <div className="mb-5 p-3.5 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl text-xs sm:text-sm text-[#C44545] font-medium">
                  {error}
                </div>
              )}

              <form onSubmit={handleBasicSubmit} className="space-y-4">
                <Input
                  label="Full Legal Name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. John Doe"
                  required
                />
                <Input
                  label="Email Address"
                  inputType="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                  autoComplete="email"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Password"
                    inputType="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    required
                    minLength={6}
                    autoComplete="new-password"
                  />
                  <Input
                    label="Confirm Password"
                    inputType="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                  />
                </div>

                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                  >
                    Continue to Role Selection
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* Step 2: Role Selection */}
          {step === 'role-select' && (
            <div>
              <div className="mb-6">
                <button
                  type="button"
                  onClick={() => setStep('basic')}
                  className="text-xs font-semibold text-[#64756E] hover:text-[#172B26] inline-flex items-center gap-1.5 mb-2"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to basic info
                </button>
                <h1 className="text-2xl font-bold text-[#172B26]">Select Your Account Role</h1>
                <p className="text-sm text-[#64756E] mt-1">
                  Choose how you will participate in the PhysioSense monitoring platform.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 mb-6">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handleRoleSelect('patient')}
                  onKeyDown={(e) => e.key === 'Enter' && handleRoleSelect('patient')}
                  className={`p-6 rounded-xl border-2 cursor-pointer transition-all duration-150 flex flex-col justify-between ${
                    role === 'patient'
                      ? 'border-[#176B52] bg-[#F2F8F5] shadow-sm'
                      : 'border-[#DFE8E2] bg-white hover:border-[#CBD8D0] hover:bg-[#FAFDFB]'
                  }`}
                >
                  <div>
                    <div className="w-12 h-12 rounded-xl bg-white border border-[#DFE8E2] text-[#176B52] flex items-center justify-center mb-4 shadow-sm">
                      <User className="w-6 h-6" />
                    </div>
                    <div className="flex items-center justify-between mb-1.5">
                      <h3 className="text-lg font-bold text-[#172B26]">Patient</h3>
                      <Badge variant="mint" size="sm">Recovery</Badge>
                    </div>
                    <p className="text-xs text-[#64756E] leading-relaxed">
                      I want to complete assigned rehabilitation exercises at home with real-time AI pose tracking and physician supervision.
                    </p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-[#DFE8E2] flex items-center justify-between text-xs font-bold text-[#176B52]">
                    <span>Select Patient</span>
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handleRoleSelect('physiotherapist')}
                  onKeyDown={(e) => e.key === 'Enter' && handleRoleSelect('physiotherapist')}
                  className={`p-6 rounded-xl border-2 cursor-pointer transition-all duration-150 flex flex-col justify-between ${
                    role === 'physiotherapist'
                      ? 'border-[#176B52] bg-[#F2F8F5] shadow-sm'
                      : 'border-[#DFE8E2] bg-white hover:border-[#CBD8D0] hover:bg-[#FAFDFB]'
                  }`}
                >
                  <div>
                    <div className="w-12 h-12 rounded-xl bg-white border border-[#DFE8E2] text-[#238A83] flex items-center justify-center mb-4 shadow-sm">
                      <Stethoscope className="w-6 h-6" />
                    </div>
                    <div className="flex items-center justify-between mb-1.5">
                      <h3 className="text-lg font-bold text-[#172B26]">Physiotherapist</h3>
                      <Badge variant="info" size="sm">Clinician</Badge>
                    </div>
                    <p className="text-xs text-[#64756E] leading-relaxed">
                      I am a licensed physical therapist looking to monitor assigned patients, review flagged exercise reps, and prescribe regimens.
                    </p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-[#DFE8E2] flex items-center justify-between text-xs font-bold text-[#238A83]">
                    <span>Select Physiotherapist</span>
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 3A: Patient Injury Details */}
          {step === 'patient-details' && (
            <div>
              <div className="mb-6">
                <button
                  type="button"
                  onClick={() => setStep('role-select')}
                  className="text-xs font-semibold text-[#64756E] hover:text-[#172B26] inline-flex items-center gap-1.5 mb-2"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to role selection
                </button>
                <h1 className="text-2xl font-bold text-[#172B26]">Patient Rehabilitation Details</h1>
                <p className="text-sm text-[#64756E] mt-1">
                  Tell us about your musculoskeletal condition to personalize your care.
                </p>
              </div>

              {error && (
                <div className="mb-5 p-3.5 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl text-xs sm:text-sm text-[#C44545] font-medium">
                  {error}
                </div>
              )}

              <form onSubmit={handlePatientSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-semibold text-[#172B26] flex items-center gap-1">
                      <span>Injury / Pain Location</span>
                      <span className="text-[#C44545] font-bold">*</span>
                    </label>
                    <select
                      value={injuryLocation}
                      onChange={(e) => setInjuryLocation(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-white text-[#172B26] border border-[#DFE8E2] rounded-lg focus:outline-none focus:border-[#176B52] focus:ring-2 focus:ring-[#176B52]/20"
                      required
                    >
                      <option value="">Select location</option>
                      <option value="shoulder">Shoulder</option>
                      <option value="elbow">Elbow</option>
                      <option value="wrist">Wrist</option>
                      <option value="hip">Hip</option>
                      <option value="knee">Knee</option>
                      <option value="ankle">Ankle</option>
                      <option value="back">Back</option>
                      <option value="neck">Neck</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-semibold text-[#172B26] flex items-center gap-1">
                      <span>Type of Condition</span>
                      <span className="text-[#C44545] font-bold">*</span>
                    </label>
                    <select
                      value={injuryType}
                      onChange={(e) => setInjuryType(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-white text-[#172B26] border border-[#DFE8E2] rounded-lg focus:outline-none focus:border-[#176B52] focus:ring-2 focus:ring-[#176B52]/20"
                      required
                    >
                      <option value="">Select type</option>
                      <option value="strain">Strain</option>
                      <option value="sprain">Sprain</option>
                      <option value="fracture">Fracture (healed)</option>
                      <option value="tendonitis">Tendonitis</option>
                      <option value="arthritis">Arthritis</option>
                      <option value="muscle_pain">Muscle Pain</option>
                      <option value="joint_pain">Joint Pain</option>
                      <option value="post_surgery">Post-Surgery Recovery</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-[#172B26] flex items-center gap-1">
                    <span>Duration of Symptoms</span>
                    <span className="text-[#C44545] font-bold">*</span>
                  </label>
                  <select
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white text-[#172B26] border border-[#DFE8E2] rounded-lg focus:outline-none focus:border-[#176B52] focus:ring-2 focus:ring-[#176B52]/20"
                    required
                  >
                    <option value="">Select duration</option>
                    <option value="less_than_week">Less than a week</option>
                    <option value="1_2_weeks">1–2 weeks</option>
                    <option value="2_4_weeks">2–4 weeks</option>
                    <option value="1_3_months">1–3 months</option>
                    <option value="3_6_months">3–6 months</option>
                    <option value="6_months_1_year">6 months to 1 year</option>
                    <option value="more_than_year">More than a year</option>
                  </select>
                </div>

                <Input
                  label="Condition Details"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe where it hurts, what triggers discomfort, and diagnosis if known"
                  required
                  multiline
                  rows={3}
                />

                <Input
                  label="Movement Limitations (Optional)"
                  value={movementLimitations}
                  onChange={(e) => setMovementLimitations(e.target.value)}
                  placeholder="e.g. Difficulty raising arm above shoulder, restricted flexion"
                />

                <div className="flex flex-col gap-1.5 pt-1">
                  <label className="text-sm font-semibold text-[#172B26] flex items-center gap-1">
                    <span>Assign Primary Physiotherapist</span>
                    <span className="text-[#C44545] font-bold">*</span>
                  </label>
                  {loadingPhysios ? (
                    <div className="p-3 bg-[#F2F8F5] text-xs text-[#64756E] rounded-lg border border-[#DFE8E2]">
                      Loading verified physiotherapists...
                    </div>
                  ) : physiotherapists.length ? (
                    <select
                      value={selectedPhysioId}
                      onChange={(e) => setSelectedPhysioId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-white text-[#172B26] border border-[#DFE8E2] rounded-lg focus:outline-none focus:border-[#176B52] focus:ring-2 focus:ring-[#176B52]/20"
                      required
                    >
                      <option value="">Select supervising clinician</option>
                      {physiotherapists.map((p) => (
                        <option key={p.id} value={p.id}>
                          Dr. {p.full_name} — {p.specialization} ({p.experience_years} yrs exp)
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="p-3 bg-[#FEF7ED] border border-[#B7791F]/30 rounded-lg text-xs text-[#B7791F]">
                      No physiotherapists registered yet. In this demo/workspace, a physiotherapist account must exist first.
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                  >
                    Review & Confirm
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* Step 3B: Physiotherapist Credentials */}
          {step === 'physio-details' && (
            <div>
              <div className="mb-6">
                <button
                  type="button"
                  onClick={() => setStep('role-select')}
                  className="text-xs font-semibold text-[#64756E] hover:text-[#172B26] inline-flex items-center gap-1.5 mb-2"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to role selection
                </button>
                <h1 className="text-2xl font-bold text-[#172B26]">Physiotherapist Clinical Credentials</h1>
                <p className="text-sm text-[#64756E] mt-1">
                  Provide your professional practice background and licensing information.
                </p>
              </div>

              {error && (
                <div className="mb-5 p-3.5 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl text-xs sm:text-sm text-[#C44545] font-medium">
                  {error}
                </div>
              )}

              <form onSubmit={handlePhysioSubmit} className="space-y-4">
                <Input
                  label="Qualification / Degree"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="e.g. Master of Physiotherapy (MPT), Doctor of Physical Therapy"
                  required
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Clinical Specialization"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    placeholder="e.g. Orthopedics, Sports Rehab, Neuro"
                    required
                  />

                  <Input
                    label="Years of Clinical Experience"
                    inputType="number"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                    placeholder="e.g. 5"
                    required
                    min={0}
                  />
                </div>

                <Input
                  label="License / Registration Number (Optional)"
                  value={registration}
                  onChange={(e) => setRegistration(e.target.value)}
                  placeholder="e.g. PT-109284-NY"
                />

                <Input
                  label="Professional Biography (Optional)"
                  value={biography}
                  onChange={(e) => setBiography(e.target.value)}
                  placeholder="Brief overview of clinical focus and patient rehabilitation methodology"
                  multiline
                  rows={3}
                />

                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                  >
                    Review & Confirm
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* Step 4: Final Confirmation */}
          {step === 'confirm' && (
            <div>
              <div className="mb-6">
                <button
                  type="button"
                  onClick={() => setStep(role === 'patient' ? 'patient-details' : 'physio-details')}
                  className="text-xs font-semibold text-[#64756E] hover:text-[#172B26] inline-flex items-center gap-1.5 mb-2"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to details
                </button>
                <h1 className="text-2xl font-bold text-[#172B26]">Review Registration</h1>
                <p className="text-sm text-[#64756E] mt-1">
                  Verify your account details before creating your profile.
                </p>
              </div>

              {error && (
                <div className="mb-5 p-3.5 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl text-xs sm:text-sm text-[#C44545] font-medium">
                  {error}
                </div>
              )}

              <div className="space-y-4 mb-6">
                <div className="bg-[#F2F8F5] p-4.5 rounded-xl border border-[#DFE8E2]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#176B52] mb-3">
                    Account Overview
                  </h3>
                  <div className="grid grid-cols-2 gap-y-2 text-sm">
                    <span className="text-[#64756E]">Full Name:</span>
                    <span className="font-semibold text-[#172B26]">{fullName}</span>
                    <span className="text-[#64756E]">Email:</span>
                    <span className="font-semibold text-[#172B26]">{email}</span>
                    <span className="text-[#64756E]">Account Role:</span>
                    <span className="font-semibold text-[#176B52] capitalize">{role}</span>
                  </div>
                </div>

                {role === 'patient' && (
                  <div className="bg-white p-4.5 rounded-xl border border-[#DFE8E2]">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#176B52] mb-3">
                      Injury & Care Assignment
                    </h3>
                    <div className="grid grid-cols-2 gap-y-2 text-sm">
                      <span className="text-[#64756E]">Injury Location:</span>
                      <span className="font-semibold text-[#172B26] capitalize">{injuryLocation}</span>
                      <span className="text-[#64756E]">Injury Type:</span>
                      <span className="font-semibold text-[#172B26] capitalize">{injuryType}</span>
                      <span className="text-[#64756E]">Duration:</span>
                      <span className="font-semibold text-[#172B26]">{duration.replace(/_/g, ' ')}</span>
                      <span className="text-[#64756E]">Description:</span>
                      <span className="font-semibold text-[#172B26] col-span-2 text-xs bg-[#F7F9F8] p-2.5 rounded-lg border border-[#DFE8E2] mt-1">
                        {description}
                      </span>
                    </div>
                  </div>
                )}

                {role === 'physiotherapist' && (
                  <div className="bg-white p-4.5 rounded-xl border border-[#DFE8E2]">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#176B52] mb-3">
                      Clinical Credentials
                    </h3>
                    <div className="grid grid-cols-2 gap-y-2 text-sm">
                      <span className="text-[#64756E]">Qualification:</span>
                      <span className="font-semibold text-[#172B26]">{qualification}</span>
                      <span className="text-[#64756E]">Specialization:</span>
                      <span className="font-semibold text-[#172B26]">{specialization}</span>
                      <span className="text-[#64756E]">Experience:</span>
                      <span className="font-semibold text-[#172B26]">{experienceYears} year(s)</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => setStep(role === 'patient' ? 'patient-details' : 'physio-details')}
                  className="sm:w-1/3"
                >
                  Edit Details
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={handleFinalSubmit}
                  loading={loading}
                  className="sm:flex-1"
                >
                  Complete Account Creation
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
