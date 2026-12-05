import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Activity, ArrowLeft, ShieldCheck, UserCheck, Stethoscope } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { backend } from '../data'
import Input from '../components/ui/Input'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Badge from '../components/ui/Badge'

export default function LoginPage() {
  const { profile, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const successMessage = (location.state as { message?: string } | null)?.message
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (profile) {
    return <Navigate to={profile.role === 'physio' ? '/physio-dashboard' : '/dashboard'} replace />
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const userProfile = await signIn(email, password)
      if (userProfile?.role === 'physio') {
        navigate('/physio-dashboard', { replace: true })
      } else {
        navigate('/dashboard', { replace: true })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const handleQuickDemo = async (demoEmail: string) => {
    setEmail(demoEmail)
    setPassword('password123')
    setError('')
    setLoading(true)
    try {
      const userProfile = await signIn(demoEmail, 'password123')
      if (userProfile?.role === 'physio') {
        navigate('/physio-dashboard', { replace: true })
      } else {
        navigate('/dashboard', { replace: true })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F9F8] flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden">
      {/* Background Subtle Highlights */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[350px] bg-gradient-to-b from-[#F2F8F5] to-transparent pointer-events-none rounded-full blur-3xl opacity-70" />

      {/* Brand Header */}
      <div className="mb-6 text-center z-10">
        <Link to="/" className="inline-flex items-center gap-2.5 group">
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
          <h1 className="text-2xl font-bold text-[#172B26]">Welcome Back</h1>
          <p className="text-sm text-[#64756E] mt-1.5">
            Sign in to access your exercise plan and clinical records
          </p>
        </div>

        {successMessage && (
          <div className="mb-5 p-3.5 bg-[#EAF5EE] border border-[#23845D]/25 rounded-xl flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#23845D] shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-[#23845D] font-medium leading-relaxed">{successMessage}</p>
          </div>
        )}

        {error && (
          <div className="mb-5 p-3.5 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl flex items-start gap-2.5">
            <p className="text-xs sm:text-sm text-[#C44545] font-medium leading-relaxed">{error}</p>
          </div>
        )}

        <form onSubmit={submit} className="space-y-4">
          <Input
            label="Email Address"
            inputType="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="name@example.com"
            autoComplete="email"
          />

          <div className="space-y-1">
            <Input
              label="Password"
              inputType="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="Enter your password"
              autoComplete="current-password"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={loading}
            className="mt-2"
          >
            Sign In to PhysioSense
          </Button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#DFE8E2] text-center space-y-3">
          <p className="text-sm text-[#64756E]">
            Don't have an account?{' '}
            <Link to="/register" className="text-[#176B52] font-semibold hover:text-[#125541]">
              Create an account
            </Link>
          </p>

          <div>
            <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64756E] hover:text-[#172B26]">
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to homepage
            </Link>
          </div>
        </div>

        {backend.mode === 'demo' && (
          <div className="mt-6 p-4 bg-[#FEF7ED] border border-[#B7791F]/30 rounded-xl">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-[#B7791F] uppercase tracking-wider">
                Demo Workspace
              </span>
              <Badge variant="warning" size="sm">Active</Badge>
            </div>
            <p className="text-xs text-[#64756E] mb-3 leading-relaxed">
              Select an account to explore without configuring Supabase credentials:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={loading}
                onClick={() => handleQuickDemo('patient@demo.local')}
                leftIcon={<UserCheck className="w-3.5 h-3.5 text-[#176B52]" />}
                className="text-xs"
              >
                Demo Patient
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={loading}
                onClick={() => handleQuickDemo('physio@demo.local')}
                leftIcon={<Stethoscope className="w-3.5 h-3.5 text-[#176B52]" />}
                className="text-xs"
              >
                Demo Physio
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
