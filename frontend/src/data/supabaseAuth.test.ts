import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { SupabaseBackend } from './supabaseBackend'

function createAuthBackend(overrides: Record<string, unknown> = {}) {
  const verifyOtp = vi.fn().mockResolvedValue({
    data: { user: { user_metadata: { role: 'patient' } }, session: {} },
    error: null,
  })
  const resend = vi.fn().mockResolvedValue({ error: null })
  const client = {
    auth: {
      verifyOtp,
      resend,
      ...overrides,
    },
  } as unknown as SupabaseClient

  return { backend: new SupabaseBackend('https://example.supabase.co', 'public-test-key', undefined, client), verifyOtp, resend }
}

describe('Supabase signup email OTP', () => {
  beforeEach(() => vi.clearAllMocks())

  it('verifies a normalized email and six-digit signup token', async () => {
    const { backend, verifyOtp } = createAuthBackend()

    await expect(backend.verifySignupOtp('  Person@Example.com ', '123987')).resolves.toBe('patient')
    expect(verifyOtp).toHaveBeenCalledWith({
      email: 'person@example.com',
      token: '123987',
      type: 'signup',
    })
  })

  it('rejects malformed tokens without calling Supabase', async () => {
    const { backend, verifyOtp } = createAuthBackend()

    await expect(backend.verifySignupOtp('person@example.com', '12345')).rejects.toThrow(/digit code/)
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('does not treat a Supabase verification error as success', async () => {
    const { backend } = createAuthBackend({
      verifyOtp: vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: new Error('Token has expired') }),
    })

    await expect(backend.verifySignupOtp('person@example.com', '123987')).rejects.toThrow('Token has expired')
  })

  it('rejects verified users with an unexpected role', async () => {
    const { backend } = createAuthBackend({
      verifyOtp: vi.fn().mockResolvedValue({
        data: { user: { user_metadata: { role: 'admin' } }, session: {} },
        error: null,
      }),
    })

    await expect(backend.verifySignupOtp('person@example.com', '123987')).rejects.toThrow('account role could not be confirmed')
  })

  it('resends the signup OTP through Supabase Auth, not the custom email service', async () => {
    const { backend, resend } = createAuthBackend()

    await backend.resendSignupOtp(' Person@Example.com ')
    expect(resend).toHaveBeenCalledWith({ type: 'signup', email: 'person@example.com' })
  })

  it('refuses signup when Supabase returns a session because email confirmation is disabled', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null })
    const signUp = vi.fn().mockResolvedValue({
      data: { user: { id: 'user-1' }, session: { access_token: 'test-token' } },
      error: null,
    })
    const client = { auth: { signUp, signOut } } as unknown as SupabaseClient
    const backend = new SupabaseBackend('https://example.supabase.co', 'public-test-key', undefined, client)

    await expect(backend.signUp('person@example.com', 'secret-password', 'Person', 'patient'))
      .rejects.toThrow('Enable email confirmations in your Supabase Auth settings')
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('requires email confirmation before treating signup as pending verification', async () => {
    const signUp = vi.fn().mockResolvedValue({
      data: { user: { id: 'user-1' }, session: null },
      error: null,
    })
    const client = { auth: { signUp } } as unknown as SupabaseClient
    const backend = new SupabaseBackend('https://example.supabase.co', 'public-test-key', undefined, client)

    await expect(backend.signUp('person@example.com', 'secret-password', 'Person', 'patient'))
      .resolves.toEqual({ needsConfirmation: true })
  })
})
