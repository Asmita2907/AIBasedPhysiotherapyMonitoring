import { describe, it, expect, beforeEach, beforeAll } from 'vitest'
import { DemoBackend } from '../data/demoBackend'

describe('DemoBackend Auth', () => {
  let backend: DemoBackend

  beforeAll(() => {
    const store = new Map<string, string>()
    globalThis.localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, String(value)),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      length: 0,
    }
  })

  beforeEach(() => {
    localStorage.clear()
    backend = new DemoBackend()
  })

  it('loads seed users by default', async () => {
    // Should be able to sign in as patient
    await backend.signIn('patient@demo.local', 'password123')
    const profile = await backend.getCurrentProfile()
    expect(profile).not.toBeNull()
    expect(profile?.email).toBe('patient@demo.local')
    expect(profile?.role).toBe('patient')
    expect(profile?.full_name).toBe('Priya Patient')
  })

  it('allows sign in as physio', async () => {
    await backend.signIn('physio@demo.local', 'password123')
    const profile = await backend.getCurrentProfile()
    expect(profile).not.toBeNull()
    expect(profile?.email).toBe('physio@demo.local')
    expect(profile?.role).toBe('physio')
    expect(profile?.full_name).toBe('Dr. Rahul Physio')
  })

  it('provides helpful error when password is wrong', async () => {
    await expect(backend.signIn('patient@demo.local', 'wrongpass')).rejects.toThrow(
      'Incorrect password. Please try again.'
    )
  })

  it('provides helpful error when email does not exist', async () => {
    await expect(backend.signIn('nonexistent@demo.local', 'password123')).rejects.toThrow(
      'No account found with this email. Please check your email or create an account.'
    )
  })

  it('allows new patient registration and auto logs in with details', async () => {
    const result = await backend.signUp(
      'newpatient@test.com',
      'password123',
      'John Patient',
      'patient',
      {
        patientDetails: {
          injuryLocation: 'shoulder',
          injuryType: 'strain',
          description: 'rotator cuff strain',
          duration: '1_2_weeks',
          movementLimitations: 'cannot lift arm overhead',
        },
      }
    )

    expect(result.needsConfirmation).toBe(false)
    const profile = await backend.getCurrentProfile()
    expect(profile).not.toBeNull()
    expect(profile?.email).toBe('newpatient@test.com')
    expect(profile?.role).toBe('patient')
    expect(profile?.full_name).toBe('John Patient')
    expect(profile?.patient_details?.injuryLocation).toBe('shoulder')
  })

  it('allows new physio registration and auto logs in with details', async () => {
    const result = await backend.signUp(
      'newphysio@test.com',
      'password123',
      'Dr. Jane Smith',
      'physio',
      {
        physioDetails: {
          qualification: 'DPT',
          specialization: 'Orthopedics',
          experienceYears: '8',
          biography: 'Specializing in shoulder rehab',
        },
      }
    )

    expect(result.needsConfirmation).toBe(false)
    const profile = await backend.getCurrentProfile()
    expect(profile).not.toBeNull()
    expect(profile?.email).toBe('newphysio@test.com')
    expect(profile?.role).toBe('physio')
    expect(profile?.full_name).toBe('Dr. Jane Smith')
    expect(profile?.physio_details?.qualification).toBe('DPT')
  })

  it('prevents registering duplicate emails', async () => {
    await backend.signUp('duplicate@test.com', 'password123', 'User One', 'patient')
    await expect(
      backend.signUp('duplicate@test.com', 'password456', 'User Two', 'patient')
    ).rejects.toThrow('An account with this email already exists')
  })

  it('supports sign out and clearing current user', async () => {
    await backend.signIn('patient@demo.local', 'password123')
    expect(await backend.getCurrentProfile()).not.toBeNull()

    await backend.signOut()
    expect(await backend.getCurrentProfile()).toBeNull()
  })

  it('notifies listeners on auth change', async () => {
    let notified = 0
    const unsub = backend.onAuthChange(() => {
      notified++
    })

    await backend.signIn('patient@demo.local', 'password123')
    expect(notified).toBe(1)

    await backend.signOut()
    expect(notified).toBe(2)

    unsub()
    await backend.signIn('physio@demo.local', 'password123')
    expect(notified).toBe(2)
  })
})
