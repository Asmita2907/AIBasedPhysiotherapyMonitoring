import { getExerciseDefinition, normalizeExerciseId } from '../exercise/registry'

export const pct = (n: number) => `${Math.round(n * 100)}%`

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function formatExerciseName(exercise?: string | null, side?: string | null) {
  const norm = normalizeExerciseId(exercise)
  const def = getExerciseDefinition(norm)
  const baseName = def.name

  if (!side) return baseName

  if (def.category === 'upper_limb' || norm === 'bicep_curl') {
    return `${baseName} (${side} arm)`
  }

  if (norm === 'knee_extension' || norm === 'straight_leg_raise') {
    return `${baseName} (${side} leg)`
  }

  if (norm === 'sit_to_stand' || norm === 'heel_raise') {
    return `${baseName} (${side} profile)`
  }

  return `${baseName} (${side})`
}

export function formatPatientName(
  profile?: { full_name?: string | null; email?: string | null; id?: string } | null,
  fallback = 'Name not provided'
): string {
  if (!profile) return fallback
  const name = profile.full_name?.trim()
  if (name && !name.toLowerCase().startsWith('patient (')) return name
  const email = profile.email?.trim()
  if (email) return email
  return fallback
}
