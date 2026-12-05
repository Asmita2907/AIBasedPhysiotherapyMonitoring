import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Activity, TrendingUp, Users, Clock, CheckCircle, Menu, X, LogOut } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import { backend } from '../../data'
import Button from '../ui/Button'
import Badge from '../ui/Badge'

export default function AppHeader() {
  const { profile, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)

  const handleSignOut = async () => {
    setIsSigningOut(true)
    try {
      await signOut()
      navigate('/login')
    } catch (err) {
      console.error('Sign out error:', err)
      setIsSigningOut(false)
    }
  }

  const isPatient = profile?.role === 'patient'
  const isPhysio = profile?.role === 'physio'

  // Generate initials for avatar
  const initials = profile?.full_name
    ? profile.full_name
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : (profile?.email?.[0] || 'U').toUpperCase()

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#DFE8E2] shadow-[0_1px_3px_rgba(23,43,38,0.04)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Brand */}
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-3 group focus:outline-none">
              <div className="w-10 h-10 rounded-xl bg-[#F2F8F5] border border-[#C3DFD5] flex items-center justify-center text-[#176B52] transition-colors group-hover:bg-[#E1EFEA]">
                <Activity className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="text-xl font-bold tracking-tight text-[#176B52]">
                    Physio<span className="text-[#238A83]">Sense</span>
                  </span>
                  {backend.mode === 'demo' && (
                    <Badge variant="warning" size="sm">
                      Demo
                    </Badge>
                  )}
                </div>
                <span className="text-[10px] uppercase tracking-wider font-semibold text-[#64756E] hidden sm:block">
                  AI Physiotherapy Monitoring
                </span>
              </div>
            </Link>

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-1 ml-4">
              {isPatient && (
                <>
                  <Link
                    to="/dashboard"
                    className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                      location.pathname === '/dashboard' || location.pathname === '/home'
                        ? 'bg-[#F2F8F5] text-[#176B52]'
                        : 'text-[#64756E] hover:text-[#172B26] hover:bg-[#F7F9F8]'
                    }`}
                  >
                    Dashboard
                  </Link>
                  <Link
                    to="/progress"
                    className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                      location.pathname === '/progress'
                        ? 'bg-[#F2F8F5] text-[#176B52]'
                        : 'text-[#64756E] hover:text-[#172B26] hover:bg-[#F7F9F8]'
                    }`}
                  >
                    Progress
                  </Link>
                </>
              )}

              {isPhysio && (
                <>
                  <Link
                    to="/physio-dashboard"
                    className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                      location.pathname === '/physio-dashboard' && !location.search.includes('tab=')
                        ? 'bg-[#F2F8F5] text-[#176B52]'
                        : 'text-[#64756E] hover:text-[#172B26] hover:bg-[#F7F9F8]'
                    }`}
                  >
                    Overview
                  </Link>
                  <Link
                    to="/physio-dashboard?tab=patients"
                    className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                      location.search.includes('tab=patients')
                        ? 'bg-[#F2F8F5] text-[#176B52]'
                        : 'text-[#64756E] hover:text-[#172B26] hover:bg-[#F7F9F8]'
                    }`}
                  >
                    Patients
                  </Link>
                  <Link
                    to="/physio-dashboard?tab=pending"
                    className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                      location.search.includes('tab=pending')
                        ? 'bg-[#F2F8F5] text-[#176B52]'
                        : 'text-[#64756E] hover:text-[#172B26] hover:bg-[#F7F9F8]'
                    }`}
                  >
                    Pending Reviews
                  </Link>
                  <Link
                    to="/physio-dashboard?tab=reviewed"
                    className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                      location.search.includes('tab=reviewed')
                        ? 'bg-[#F2F8F5] text-[#176B52]'
                        : 'text-[#64756E] hover:text-[#172B26] hover:bg-[#F7F9F8]'
                    }`}
                  >
                    Completed Reviews
                  </Link>
                </>
              )}
            </nav>
          </div>

          {/* User Profile & Actions */}
          <div className="hidden md:flex items-center gap-3">
            {profile && (
              <div className="flex items-center gap-3 pl-3 border-l border-[#DFE8E2]">
                <div className="w-8 h-8 rounded-full bg-[#E1EFEA] border border-[#C3DFD5] text-[#176B52] font-bold text-xs flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="flex flex-col text-left">
                  <span className="text-xs font-semibold text-[#172B26] leading-tight max-w-[140px] truncate">
                    {profile.full_name || profile.email}
                  </span>
                  <span className="text-[11px] text-[#64756E]">
                    {isPhysio ? 'Physiotherapist' : 'Patient'}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleSignOut}
                  disabled={isSigningOut}
                  className="text-[#64756E] hover:text-[#C44545] hover:bg-[#FDF2F2]"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4 mr-1.5" />
                  <span>Sign out</span>
                </Button>
              </div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="flex md:hidden items-center gap-2">
            <button
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="p-2 text-[#64756E] hover:text-[#172B26] hover:bg-[#F2F8F5] rounded-lg transition-colors focus:outline-none"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#DFE8E2] bg-white px-4 pt-3 pb-5 space-y-2 shadow-lg animate-in slide-in-from-top-2 duration-150">
          {profile && (
            <div className="flex items-center gap-3 p-3 bg-[#F2F8F5] rounded-xl mb-3 border border-[#DFE8E2]">
              <div className="w-9 h-9 rounded-full bg-[#E1EFEA] border border-[#C3DFD5] text-[#176B52] font-bold text-sm flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-bold text-[#172B26]">{profile.full_name || profile.email}</span>
                <span className="text-xs text-[#64756E]">
                  {isPhysio ? 'Physiotherapist Account' : 'Patient Account'}
                </span>
              </div>
            </div>
          )}

          {isPatient && (
            <>
              <Link
                to="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-[#172B26] hover:bg-[#F2F8F5]"
              >
                <Activity className="w-4 h-4 text-[#176B52]" />
                Dashboard
              </Link>
              <Link
                to="/progress"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-[#172B26] hover:bg-[#F2F8F5]"
              >
                <TrendingUp className="w-4 h-4 text-[#176B52]" />
                Progress Tracking
              </Link>
            </>
          )}

          {isPhysio && (
            <>
              <Link
                to="/physio-dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-[#172B26] hover:bg-[#F2F8F5]"
              >
                <Activity className="w-4 h-4 text-[#176B52]" />
                Overview
              </Link>
              <Link
                to="/physio-dashboard?tab=patients"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-[#172B26] hover:bg-[#F2F8F5]"
              >
                <Users className="w-4 h-4 text-[#176B52]" />
                Assigned Patients
              </Link>
              <Link
                to="/physio-dashboard?tab=pending"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-[#172B26] hover:bg-[#F2F8F5]"
              >
                <Clock className="w-4 h-4 text-[#176B52]" />
                Pending Reviews
              </Link>
              <Link
                to="/physio-dashboard?tab=reviewed"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-[#172B26] hover:bg-[#F2F8F5]"
              >
                <CheckCircle className="w-4 h-4 text-[#176B52]" />
                Reviewed Sessions
              </Link>
            </>
          )}

          <div className="pt-2 border-t border-[#DFE8E2]">
            <Button
              variant="outline"
              size="md"
              fullWidth
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="text-[#C44545] border-[#DFE8E2] hover:bg-[#FDF2F2]"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      )}
    </header>
  )
}
