import type { RepFrame } from '../exercise/types'

interface Props {
  frames: RepFrame[]
  cursorMs?: number
  thresholds?: { value: number; label: string }[]
  primaryKey?: 'elbowAngle' | 'shoulderAngle' | 'primaryAngle'
  secondaryKey?: 'elbowAngle' | 'shoulderAngle' | 'secondaryAngle'
  maxDeg?: number
}

const W = 520
const H = 220
const PAD = { left: 40, right: 12, top: 12, bottom: 28 }

export default function AngleChart({
  frames,
  cursorMs,
  thresholds = [],
  primaryKey = 'primaryAngle',
  secondaryKey = 'secondaryAngle',
  maxDeg = 180,
}: Props) {
  const duration = Math.max(1, frames[frames.length - 1]?.t ?? 1)
  const x = (t: number) => PAD.left + (t / duration) * (W - PAD.left - PAD.right)
  const y = (deg: number) => PAD.top + (1 - Math.min(maxDeg, Math.max(0, deg)) / maxDeg) * (H - PAD.top - PAD.bottom)

  const path = (mode: 'primary' | 'secondary') => {
    let d = ''
    let pen = false
    for (const f of frames) {
      let v: number | null = null
      if (mode === 'primary') {
        v = f[primaryKey] !== undefined ? f[primaryKey] : f.elbowAngle
      } else {
        v = f[secondaryKey] !== undefined ? f[secondaryKey] : f.shoulderAngle
      }

      if (v === null || v === undefined) {
        pen = false
        continue
      }
      d += `${pen ? 'L' : 'M'}${x(f.t).toFixed(1)},${y(v).toFixed(1)}`
      pen = true
    }
    return d
  }

  const ticks = maxDeg <= 1 ? [0, 0.25, 0.5, 0.75, 1.0] : [0, 45, 90, 135, 180]

  return (
    <svg className="angle-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Joint angles over the rep">
      {ticks.map((deg) => (
        <g key={deg}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(deg)} y2={y(deg)} className="grid" />
          <text x={PAD.left - 6} y={y(deg) + 4} textAnchor="end" className="tick">
            {maxDeg <= 1 ? `${Math.round(deg * 100)}%` : `${deg}°`}
          </text>
        </g>
      ))}
      {thresholds.map((th) => (
        <g key={th.label}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(th.value)} y2={y(th.value)} className="threshold" />
          <text x={W - PAD.right - 4} y={y(th.value) - 4} textAnchor="end" className="threshold-label">
            {th.label}
          </text>
        </g>
      ))}
      <path d={path('secondary')} className="line shoulder" />
      <path d={path('primary')} className="line elbow" />
      {cursorMs !== undefined && <line x1={x(cursorMs)} x2={x(cursorMs)} y1={PAD.top} y2={H - PAD.bottom} className="cursor" />}
      <text x={(W + PAD.left) / 2} y={H - 6} textAnchor="middle" className="tick">
        time ({(duration / 1000).toFixed(1)} s)
      </text>
    </svg>
  )
}
