import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { type Role } from './data'
import AppHeader from './components/layout/AppHeader'
import ExercisePage from './pages/ExercisePage'
import ExerciseInstructions from './pages/ExerciseInstructions'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import OTPVerificationPage from './pages/OTPVerificationPage'
import PatientDashboard from './pages/PatientDashboard'
import ProgressPage from './pages/ProgressPage'
import RegistrationPage from './pages/RegistrationPage'
import ReviewPage from './pages/ReviewPage'
import ReviewQueuePage from './pages/ReviewQueuePage'
import PhysiotherapistDashboard from './pages/PhysiotherapistDashboard'
import PatientProfilePage from './pages/PatientProfilePage'
import SessionPage from './pages/SessionPage'

function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { profile, loading } = useAuth()
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9F8]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-[#176B52] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-[#64756E]">Loading PhysioSense...</p>
        </div>
      </div>
    )
  }
  if (!profile) return <Navigate to="/login" replace />
  if (profile.role !== role) return <Navigate to="/" replace />
  return <>{children}</>
}

function Home() {
  const { profile, loading } = useAuth()
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9F8]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-[#176B52] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-[#64756E]">Loading PhysioSense...</p>
        </div>
      </div>
    )
  }
  if (!profile) return <LandingPage />
  return <Navigate to={profile.role === 'physio' ? '/physio-dashboard' : '/dashboard'} replace />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/verify-otp" element={<OTPVerificationPage />} />
          <Route path="/register" element={<RegistrationPage />} />

          <Route
            path="/dashboard"
            element={
              <RequireRole role="patient">
                <div className="min-h-screen bg-[#F7F9F8] flex flex-col">
                  <AppHeader />
                  <main className="flex-1 p-0">
                    <PatientDashboard />
                  </main>
                </div>
              </RequireRole>
            }
          />

          <Route
            path="/home"
            element={<Navigate to="/dashboard" replace />}
          />

          <Route
            path="/progress"
            element={
              <RequireRole role="patient">
                <div className="min-h-screen bg-[#F7F9F8] flex flex-col">
                  <AppHeader />
                  <main className="flex-1 p-0">
                    <ProgressPage />
                  </main>
                </div>
              </RequireRole>
            }
          />

          <Route
            path="/exercise/bicep-curl/instructions"
            element={
              <RequireRole role="patient">
                <div className="min-h-screen bg-[#F7F9F8] flex flex-col">
                  <AppHeader />
                  <main className="flex-1 p-0">
                    <ExerciseInstructions />
                  </main>
                </div>
              </RequireRole>
            }
          />

          <Route
            path="/exercise/:exerciseId/instructions"
            element={
              <RequireRole role="patient">
                <div className="min-h-screen bg-[#F7F9F8] flex flex-col">
                  <AppHeader />
                  <main className="flex-1 p-0">
                    <ExerciseInstructions />
                  </main>
                </div>
              </RequireRole>
            }
          />

          <Route
            path="/exercise/bicep-curl"
            element={
              <RequireRole role="patient">
                <div className="min-h-screen bg-[#F7F9F8] flex flex-col">
                  <AppHeader />
                  <main className="flex-1 p-4 md:p-6 max-w-7xl mx-auto w-full">
                    <ExercisePage />
                  </main>
                </div>
              </RequireRole>
            }
          />

          <Route
            path="/exercise/:exerciseId"
            element={
              <RequireRole role="patient">
                <div className="min-h-screen bg-[#F7F9F8] flex flex-col">
                  <AppHeader />
                  <main className="flex-1 p-4 md:p-6 max-w-7xl mx-auto w-full">
                    <ExercisePage />
                  </main>
                </div>
              </RequireRole>
            }
          />

          <Route
            path="/sessions/:id"
            element={
              <RequireRole role="patient">
                <div className="min-h-screen bg-[#F7F9F8] flex flex-col">
                  <AppHeader />
                  <main className="flex-1 p-4 md:p-8 max-w-5xl mx-auto w-full">
                    <SessionPage />
                  </main>
                </div>
              </RequireRole>
            }
          />

          <Route
            path="/physio-dashboard"
            element={
              <RequireRole role="physio">
                <div className="min-h-screen bg-[#F7F9F8] flex flex-col">
                  <AppHeader />
                  <main className="flex-1 p-0">
                    <PhysiotherapistDashboard />
                  </main>
                </div>
              </RequireRole>
            }
          />

          <Route
            path="/physio/patient/:patientId"
            element={
              <RequireRole role="physio">
                <div className="min-h-screen bg-[#F7F9F8] flex flex-col">
                  <AppHeader />
                  <main className="flex-1 p-0">
                    <PatientProfilePage />
                  </main>
                </div>
              </RequireRole>
            }
          />

          <Route
            path="/queue"
            element={
              <RequireRole role="physio">
                <ReviewQueuePage />
              </RequireRole>
            }
          />

          <Route
            path="/review/:repId"
            element={
              <RequireRole role="physio">
                <div className="min-h-screen bg-[#F7F9F8] flex flex-col">
                  <AppHeader />
                  <main className="flex-1 p-4 md:p-8 max-w-6xl mx-auto w-full">
                    <ReviewPage />
                  </main>
                </div>
              </RequireRole>
            }
          />

          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
