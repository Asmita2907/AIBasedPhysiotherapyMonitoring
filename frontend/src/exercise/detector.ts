import type { Landmark, RepResult, Side } from './types'

export interface FrameUpdate {
  elbowAngle: number | null
  shoulderAngle: number | null
  primaryAngle: number | null
  secondaryAngle: number | null
  state: string
  tracked: boolean
  rep?: RepResult
  trackingLost?: boolean
  notice?: string
}

export interface AnalyzerOptions {
  side: Side
  aspect?: number
  confidenceThreshold?: number
  rules?: Record<string, unknown>
}

export interface ExerciseDetector {
  readonly exerciseId: string
  readonly side: Side
  confidenceThreshold: number
  get reps(): number
  setAspect(aspect: number): void
  update(landmarks: Landmark[] | null, timestamp: number): FrameUpdate
  flush(timestamp: number): RepResult | null
  reset(): void
  getPrimaryAngleName(): string
  getSecondaryAngleName(): string | null
  getThresholds(): { value: number; label: string }[]
  getCurrentNotice(state: string, primaryAngle: number | null): string
}
