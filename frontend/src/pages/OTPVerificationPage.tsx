import { useEffect, useState } from 'react'
import { useNavigate, useLocation, Navigate, Link } from 'react-router-dom'
import { Mail, ArrowRight, ArrowLeft, RefreshCw, Activity, ShieldCheck, AlertCircle } from 'lucide-react'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import { useAuth } from '../auth/AuthContext'
import { backend } from '../data'

interface LocationState {
  email?: string
}

export default function OTPVerificationPage() {
  const { profile, refresh } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as LocationState | null

  const [email, setEmail] = useState(state?.email || '')
  const [otp, setOtp] = useState('')
  const [step, setStep] = useState<'email' | 'otp'>(state?.email ? 'otp' : 'email')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [resendLoading, setResendLoading] = useState(false)

  const cooldownActive = cooldown > 0
  useEffect(() => {
    if (!cooldownActive) return
    const timer = window.setInterval(() => {
      setCooldown((previous) => (previous <= 1 ? 0 : previous - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownActive])

  if (profile) {
    return <Navigate to={profile.role === 'physio' ? '/physio-dashboard' : '/dashboard'} replace />
  }

  const requestCode = async (isResend = false) => {
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail) {
      setError('Please enter the email address used to create your account.')
      return
    }
    if (backend.mode !== 'supabase') {
      setError('Real email verification requires a configured Supabase Auth connection. Demo mode stores sessions in browser.')
      return
    }

    setLoading(!isResend)
    setResendLoading(isResend)
    setError('')
    setInfo('')
    try {
      await backend.resendSignupOtp(normalizedEmail)
      setEmail(normalizedEmail)
      setStep('otp')
      setOtp('')
      setCooldown(60)
      setInfo('A verification code has been requested. Check your inbox and spam folder.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request a verification code. Please try again.')
    } finally {
      setLoading(false)
      setResendLoading(false)
    }
  }

  const handleVerifyOTP = async () => {
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail) {
      setError('Please enter your email address.')
      setStep('email')
      return
    }
    if (!/^\d{6,8}$/.test(otp)) {
      setError('Enter the 6 to 8 digit verification code sent to your email.')
      return
    }
    if (backend.mode !== 'supabase') {
      setError('Real email verification is unavailable in demo mode.')
      return
    }

    setLoading(true)
    setError('')
    setInfo('')
    try {
      const verifiedRole = await backend.verifySignupOtp(normalizedEmail, otp)
      const currentProfile = await refresh()
      const role = currentProfile?.role ?? verifiedRole
      navigate(role === 'physio' ? '/physio-dashboard' : '/dashboard', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed. Code may have expired or is incorrect.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F9F8] flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden">
      {/* Background Subtle Highlights */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[300px] bg-gradient-to-b from-[#F2F8F5] to-transparent pointer-events-none rounded-full blur-3xl opacity-70" />

      {/* Brand Header */}
      <div className="mb-6 text-center z-10">
        <Link to="/" className="inline-flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#F2F8F5] border border-[#C3DFD5] flex items-center justify-center text-[#176B52] shadow-sm">
            <Activity className="w-6 h-6 stroke-[2.2]" />
          </div>
          <span className="text-2xl font-bold tracking-tight text-[#176B52]">
            Physio<span className="text-[#238A83]">Sense</span>
          </span>
        </Link>
      </div>

      <Card variant="elevated" className="w-full max-w-md p-7 sm:p-9 relative z-10">
        <div className="text-center mb-6">
          <div className="w-14 h-14 bg-[#F2F8F5] border border-[#C3DFD5] rounded-2xl flex items-center justify-center text-[#176B52] mx-auto mb-4 shadow-sm">
            <Mail className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-[#172B26]">
            {step === 'email' ? 'Verify Your Email' : 'Enter Verification Code'}
          </h1>
          <p className="text-sm text-[#64756E] mt-1.5 leading-relaxed">
            {step === 'email'
              ? 'Enter the email address you registered with to receive your secure OTP code.'
              : 'We have dispatched a verification code to your registered email address.'}
          </p>
        </div>

        {error && (
          <div role="alert" className="mb-5 p-3.5 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-[#C44545] shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-[#C44545] font-medium leading-relaxed">{error}</p>
          </div>
        )}

        {info && (
          <div role="status" className="mb-5 p-3.5 bg-[#EAF5EE] border border-[#23845D]/25 rounded-xl flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#23845D] shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-[#23845D] font-medium leading-relaxed">{info}</p>
          </div>
        )}

        {step === 'email' && (
          <div className="space-y-4">
            <Input
              label="Email Address"
              inputType="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              autoComplete="email"
              required
            />
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={() => requestCode()}
              loading={loading || resendLoading}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Request Verification Code
            </Button>
          </div>
        )}

        {step === 'otp' && (
          <div className="space-y-5">
            <div className="bg-[#F2F8F5] p-3.5 rounded-xl border border-[#DFE8E2] text-xs">
              <span className="text-[#64756E] block mb-0.5">Verification target:</span>
              <span className="font-semibold text-[#172B26] break-all text-sm">{email}</span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="otp-input" className="text-sm font-semibold text-[#172B26]">
                Security Code
              </label>
              <input
                id="otp-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={8}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="000000"
                autoComplete="one-time-code"
                className="w-full text-center tracking-[0.35em] text-2xl font-mono py-3 font-bold text-[#172B26] bg-white border border-[#DFE8E2] rounded-xl focus:outline-none focus:border-[#176B52] focus:ring-2 focus:ring-[#176B52]/20"
                required
              />
              <p className="text-[11px] text-[#64756E] text-center">
                Enter the 6–8 digits from your verification email
              </p>
            </div>

            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={handleVerifyOTP}
              loading={loading}
              disabled={loading || otp.length < 6 || otp.length > 8}
            >
              Verify & Complete Sign In
            </Button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => requestCode(true)}
                disabled={cooldown > 0 || resendLoading || loading}
                className="text-xs font-semibold text-[#176B52] hover:text-[#125541] disabled:text-[#64756E]/60 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resendLoading ? 'animate-spin' : ''}`} />
                {cooldown > 0
                  ? `Request new code in ${cooldown}s`
                  : resendLoading
                  ? 'Requesting code...'
                  : 'Resend verification code'}
              </button>
            </div>

            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setStep('email')
                  setOtp('')
                  setError('')
                  setInfo('')
                }}
                className="text-xs text-[#64756E] hover:text-[#172B26] underline font-medium"
              >
                Change email address
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 pt-5 border-t border-[#DFE8E2] text-center space-y-2">
          <Link
            to="/register"
            className="text-xs font-semibold text-[#64756E] hover:text-[#172B26] inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to registration
          </Link>
          <div>
            <Link
              to="/login"
              className="text-xs font-medium text-[#176B52] hover:text-[#125541]"
            >
              Sign In with existing account
            </Link>
          </div>
        </div>
      </Card>
    </div>
  )
}
