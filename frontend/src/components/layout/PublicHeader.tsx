import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Activity, Menu, X, ArrowRight } from 'lucide-react'
import Button from '../ui/Button'
import Badge from '../ui/Badge'
import { useAuth } from '../../auth/AuthContext'
import { backend } from '../../data'

export default function PublicHeader() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const handleSignOut = async () => {
    await signOut()
    navigate('/')
  }

  return (
    <header className="bg-white border-b border-[#DFE8E2] sticky top-0 z-40 shadow-[0_1px_3px_rgba(23,43,38,0.04)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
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

          {/* Nav links */}
          <nav className="hidden md:flex items-center gap-7">
            <Link to="/" className="text-[#64756E] hover:text-[#176B52] transition-colors text-sm font-medium">
              Home
            </Link>
            <a href="#features" className="text-[#64756E] hover:text-[#176B52] transition-colors text-sm font-medium">
              Features
            </a>
            <a href="#how-it-works" className="text-[#64756E] hover:text-[#176B52] transition-colors text-sm font-medium">
              How It Works
            </a>
            <a href="#exercises" className="text-[#64756E] hover:text-[#176B52] transition-colors text-sm font-medium">
              Exercises
            </a>
            <a href="#about" className="text-[#64756E] hover:text-[#176B52] transition-colors text-sm font-medium">
              About
            </a>
          </nav>

          {/* Action buttons */}
          <div className="hidden md:flex items-center gap-3">
            {profile ? (
              <>
                <Link to={profile.role === 'physio' ? '/physio-dashboard' : '/dashboard'}>
                  <Button variant="primary" size="sm">
                    {profile.role === 'physio' ? 'Doctor Portal' : 'Patient Portal'}
                  </Button>
                </Link>
                <Button variant="ghost" size="sm" onClick={handleSignOut}>
                  Sign Out
                </Button>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary" size="sm" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
                    Get Started
                  </Button>
                </Link>
              </>
            )}
          </div>

          {/* Mobile menu button */}
          <div className="md:hidden flex items-center">
            <button
              onClick={() => setMobileMenuOpen((p) => !p)}
              className="p-2 text-[#64756E] hover:text-[#172B26] hover:bg-[#F2F8F5] rounded-lg transition-colors focus:outline-none"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#DFE8E2] bg-white px-4 pt-3 pb-5 space-y-2 shadow-lg">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-lg text-sm font-medium text-[#172B26] hover:bg-[#F2F8F5]"
          >
            Home
          </Link>
          <a
            href="#features"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-lg text-sm font-medium text-[#172B26] hover:bg-[#F2F8F5]"
          >
            Features
          </a>
          <a
            href="#how-it-works"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-lg text-sm font-medium text-[#172B26] hover:bg-[#F2F8F5]"
          >
            How It Works
          </a>
          <a
            href="#exercises"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-lg text-sm font-medium text-[#172B26] hover:bg-[#F2F8F5]"
          >
            Exercises
          </a>
          <a
            href="#about"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-lg text-sm font-medium text-[#172B26] hover:bg-[#F2F8F5]"
          >
            About
          </a>
          <div className="pt-3 border-t border-[#DFE8E2] space-y-2">
            {profile ? (
              <>
                <Link
                  to={profile.role === 'physio' ? '/physio-dashboard' : '/dashboard'}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Button variant="primary" size="md" fullWidth>
                    {profile.role === 'physio' ? 'Doctor Portal' : 'Patient Portal'}
                  </Button>
                </Link>
                <Button variant="outline" size="md" fullWidth onClick={handleSignOut}>
                  Sign Out
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="outline" size="md" fullWidth>
                    Sign In
                  </Button>
                </Link>
                <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="primary" size="md" fullWidth>
                    Get Started
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
