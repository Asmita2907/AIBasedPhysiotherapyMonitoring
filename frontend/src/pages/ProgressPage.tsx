import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { backend, type SessionRecord } from '../data'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
} from 'recharts'
import {
  TrendingUp,
  ArrowLeft,
  ExternalLink,
} from 'lucide-react'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import Badge from '../components/ui/Badge'
import EmptyState from '../components/ui/EmptyState'
import { formatExerciseName } from './format'

export default function ProgressPage() {
  useAuth()
  const [sessions, setSessions] = useState<SessionRecord[] | null>(null)
  const [error, setError] = useState('')
  const [timeRange, setTimeRange] = useState<'week' | 'month' | 'all'>('all')

  useEffect(() => {
    backend.listMySessions().then(setSessions).catch((e) => setError(e.message))
  }, [])

  const filteredSessions =
    sessions?.filter((s) => {
      if (timeRange === 'all') return true
      const sessionDate = new Date(s.started_at)
      const now = new Date()
      const daysAgo = timeRange === 'week' ? 7 : 30
      const cutoffDate = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000)
      return sessionDate >= cutoffDate
    }) || []

  const totalReps = filteredSessions.reduce((sum, s) => sum + s.total_reps, 0)
  const correctReps = filteredSessions.reduce((sum, s) => sum + s.correct_reps, 0)
  const accuracy = totalReps > 0 ? Math.round((correctReps / totalReps) * 100) : 0
  const flaggedReps = filteredSessions.reduce((sum, s) => sum + s.flagged_reps, 0)

  // Prepare chart data
  const chartData = filteredSessions.map((s) => ({
    date: new Date(s.started_at).toLocaleDateString([], { month: 'short', day: 'numeric' }),
    correct: s.correct_reps,
    incorrect: s.total_reps - s.correct_reps,
    accuracy: s.total_reps > 0 ? Math.round((s.correct_reps / s.total_reps) * 100) : 0,
  }))

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#DFE8E2]">
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            className="p-2 text-[#64756E] hover:text-[#172B26] hover:bg-white rounded-lg border border-[#DFE8E2] transition-colors"
            title="Return to dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[#172B26]">Rehabilitation Progress Analytics</h1>
              <Badge variant="mint" size="sm">Longitudinal Data</Badge>
            </div>
            <p className="text-xs text-[#64756E]">
              Track your biomechanical progress, repetition volume, and joint form accuracy over time
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="time-range" className="text-xs font-semibold text-[#64756E]">Filter Window:</label>
          <select
            id="time-range"
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value as 'week' | 'month' | 'all')}
            className="px-3 py-1.5 border border-[#DFE8E2] rounded-lg text-xs font-semibold bg-white text-[#172B26] focus:outline-none focus:border-[#176B52]"
          >
            <option value="week">Past 7 Days</option>
            <option value="month">Past 30 Days</option>
            <option value="all">All-Time History</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-[#FDF2F2] border border-[#C44545]/25 rounded-xl text-xs sm:text-sm text-[#C44545] font-medium">
          {error}
        </div>
      )}

      {!sessions && <p className="text-xs text-[#64756E]">Loading progress telemetry...</p>}

      {sessions && sessions.length === 0 && (
        <EmptyState
          icon={<TrendingUp className="w-7 h-7" />}
          title="No Progress Recorded Yet"
          description="Complete your prescribed repetitions to populate the tracking charts and historical trends."
          action={
            <Link to="/exercise/bicep-curl/instructions">
              <Button variant="primary" size="md">Start First Session</Button>
            </Link>
          }
        />
      )}

      {sessions && sessions.length > 0 && (
        <>
          {/* Key Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card variant="bordered" className="p-5">
              <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-1">
                Completed Sessions
              </span>
              <p className="text-3xl font-extrabold text-[#172B26]">{filteredSessions.length}</p>
              <p className="text-xs text-[#64756E] mt-0.5">Recorded sets</p>
            </Card>

            <Card variant="bordered" className="p-5">
              <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-1">
                Total Reps Done
              </span>
              <p className="text-3xl font-extrabold text-[#238A83]">{totalReps}</p>
              <p className="text-xs text-[#64756E] mt-0.5">Tracked repetitions</p>
            </Card>

            <Card variant="bordered" className="p-5">
              <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-1">
                Average Form Accuracy
              </span>
              <p className="text-3xl font-extrabold text-[#23845D]">{accuracy}%</p>
              <p className="text-xs text-[#64756E] mt-0.5">Correct joint form</p>
            </Card>

            <Card variant="bordered" className="p-5">
              <span className="text-[11px] font-bold text-[#64756E] uppercase tracking-wider block mb-1">
                Flagged for Review
              </span>
              <p className="text-3xl font-extrabold text-[#B7791F]">{flaggedReps}</p>
              <p className="text-xs text-[#64756E] mt-0.5">Routed to clinician</p>
            </Card>
          </div>

          {/* Interactive Recharts */}
          <div className="grid lg:grid-cols-2 gap-6">
            <Card variant="bordered" className="p-6">
              <h3 className="font-bold text-sm text-[#172B26] uppercase tracking-wider mb-4">
                Repetitions Per Session (Correct vs Fault)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#DFE8E2" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64756E' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64756E' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#DFE8E2',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="correct" fill="#23845D" name="Correct Reps" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="incorrect" fill="#C44545" name="Flagged Faults" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card variant="bordered" className="p-6">
              <h3 className="font-bold text-sm text-[#172B26] uppercase tracking-wider mb-4">
                Form Accuracy Percentage Trend
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#DFE8E2" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64756E' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64756E' }} domain={[0, 100]} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#DFE8E2',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="accuracy"
                      stroke="#176B52"
                      strokeWidth={2.5}
                      dot={{ fill: '#176B52', r: 4 }}
                      activeDot={{ r: 6 }}
                      name="Accuracy %"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Session Details Table */}
          <Card variant="bordered" className="overflow-hidden">
            <div className="p-4 bg-[#FAFDFB] border-b border-[#DFE8E2]">
              <h3 className="font-bold text-sm text-[#172B26] uppercase tracking-wider">Historical Sessions</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAFDFB] border-b border-[#DFE8E2]">
                  <tr>
                    <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase">Date</th>
                    <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase">Exercise</th>
                    <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase">Total Reps</th>
                    <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase">Correct</th>
                    <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase">Faults</th>
                    <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase">Accuracy</th>
                    <th className="px-4 py-3 text-xs font-bold text-[#64756E] uppercase text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE8E2]">
                  {filteredSessions.map((s) => {
                    const sessAcc = s.total_reps > 0 ? Math.round((s.correct_reps / s.total_reps) * 100) : 0
                    return (
                      <tr key={s.id} className="hover:bg-[#F2F8F5]/30 transition-colors">
                        <td className="px-4 py-3 text-xs font-medium text-[#172B26]">
                          {new Date(s.started_at).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold text-[#172B26]">
                          {formatExerciseName(s.exercise, s.side)}
                        </td>
                        <td className="px-4 py-3 text-xs font-extrabold text-[#172B26]">
                          {s.total_reps}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold text-[#23845D]">
                          {s.correct_reps}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold text-[#C44545]">
                          {s.total_reps - s.correct_reps}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <Badge variant={sessAcc >= 80 ? 'success' : sessAcc >= 60 ? 'warning' : 'error'} size="sm">
                            {sessAcc}%
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-right">
                          <Link
                            to={`/sessions/${s.id}`}
                            className="text-[#176B52] hover:text-[#125541] font-bold inline-flex items-center gap-1"
                          >
                            <span>Details</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
