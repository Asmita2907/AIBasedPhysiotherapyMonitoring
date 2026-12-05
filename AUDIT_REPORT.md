# Audit Report: AI-Based Physiotherapy Monitoring System

**Date:** October 20, 2026  
**Auditor:** Senior Full-Stack, CV, Security & Database Engineering Specialist  
**System Evaluated:** AI-Based Physiotherapy Monitoring System (React + Vite + MediaPipe + FastAPI + Supabase + Express Email Service)

---

## 1. Executive Summary

A comprehensive architectural and code-level audit was conducted across the full stack of the AI-Based Physiotherapy Monitoring System. The audit identified several critical security, data integrity, and computer-vision bugs that severely degraded the platform's reliability:
1. **Broken Repetition Counter & Degraded Thresholds:** The bicep-curl analyzer rules were artificially loosened, breaking 7 core automated tests and counting invalid movements while missing genuine reps.
2. **Insecure Authentication & OTP Verification:** Hardcoded bypass code (`123456`), plaintext passwords passed across React Router state, unhashed OTP storage, and lack of server-side registration gating.
3. **Database Migration Dependency Ordering:** Migrations 02 and 03 defined RLS policies depending on a table (`physiotherapist_patient_assignments`) that is not created until migration 04, failing fresh deployments.
4. **Physiotherapist Role Coercion in Database Trigger:** The PostgreSQL trigger `handle_new_user()` hardcoded `role = 'patient'`, silently downgrading physiotherapist registrations to patient accounts.
5. **Non-Atomic Session Persistence:** Sessions and individual repetitions were saved via two detached REST inserts, leading to orphan sessions on partial network failure.
6. **Silent Demo Fallback:** In production, missing Supabase environment variables silently stored clinical data in browser `localStorage` without explicit authorization.

---

## 2. Verified Vulnerabilities & Bugs

| ID | Issue | Severity | Affected Files | Status |
|---|---|---|---|---|
| **SEC-01** | Hardcoded OTP Bypass (`123456`) & Missing Verification Proof | **CRITICAL** | `frontend/src/pages/OTPVerificationPage.tsx`, `email-service/src/index.js` | Verified |
| **SEC-02** | Plaintext Passwords in Router State History | **HIGH** | `frontend/src/pages/RegistrationPage.tsx`, `frontend/src/pages/OTPVerificationPage.tsx` | Verified |
| **SEC-03** | Insecure OTP Generation & Plaintext Storage in Memory | **HIGH** | `email-service/src/index.js` | Verified |
| **DB-01** | Migration Dependency Inversion (`physiotherapist_patient_assignments`) | **HIGH** | `supabase/migrations/20261018000002_add_patient_profiles.sql`, `...03_add_physio_profiles.sql`, `...04_add_assignments_table.sql` | Verified |
| **DB-02** | `handle_new_user()` Trigger Hardcodes `'patient'` Role | **HIGH** | `supabase/migrations/20261017000000_initial_schema.sql` | Verified |
| **DB-03** | Non-Atomic Persistence for Exercise Sessions & Reps | **HIGH** | `frontend/src/data/supabaseBackend.ts` | Verified |
| **CV-01** | Biomechanical Threshold Degradation & State Machine Failure | **CRITICAL** | `frontend/src/exercise/bicepCurl.ts`, `frontend/src/exercise/bicepCurl.test.ts` | Verified |
| **ARC-01** | Silent Production Fallback to LocalStorage Demo Backend | **HIGH** | `frontend/src/data/index.ts` | Verified |
| **SEC-04** | Overly Permissive Assignment Insert RLS Policy (`check (true)`) | **MEDIUM** | `supabase/migrations/20261018000004_add_assignments_table.sql` | Verified |
| **UI-01** | Healthcare SaaS Design Inconsistency & Missing Real-Time Overlays | **MEDIUM** | `frontend/src/pages/ExercisePage.tsx`, `PatientDashboard.tsx` | Verified |

---

## 3. Detailed Root Cause Analysis & Proposed Fixes

### 3.1 CV-01: Bicep Curl State Machine & Clinical Threshold Degradation
- **Root Cause:** In an attempt to make rep detection "easier", clinical thresholds in `DEFAULT_RULES` were weakened (`extendedAngle: 130`, `curledAngle: 80`, `settleMs: 100`, `startAngle: 125`, `minCountAngle: 95`), and rep filtering logic was replaced with `rep.minElbow > rep.maxElbowAfter - 5`. This broke 7 unit tests in `bicepCurl.test.ts`:
  1. Failed to detect incomplete elbow extension (135° extension was marked correct).
  2. Failed to apply tempo feedback for fast reps (<1000ms).
  3. Counted minute 120° movements instead of ignoring partial twitches (>110°).
  4. Failed to finalize a rep when the next rep started immediately.
  5. Failed to flag close calls for physiotherapist review.
  6. Failed to drop reps during prolonged tracking loss (>1000ms).
  7. Failed set summary statistics.
- **Proposed Fix:** 
  1. Restore biomechanically sound clinical thresholds: `extendedAngle: 150`, `curledAngle: 60`, `startAngle: 130`, `minCountAngle: 110`, `maxShoulderSwing: 35`, `minRepDurationMs: 1000`, `settleMs: 400`, `lostTrackingMs: 1000`, `minVisibility: 0.7`.
  2. Implement an Exponential Moving Average (EMA) filter on elbow and shoulder joint angles (`alpha = 0.65`) to filter out camera noise.
  3. Formalize a 5-phase deterministic state machine: `ready` -> `curling` -> `curled` -> `returning` -> `completed` with hysteresis and refractory period (`rearm lockout`) preventing duplicate triggers.
  4. Separate form coaching (tempo tips, swing alerts) from completion scoring.

---

### 3.2 SEC-01 & SEC-03: OTP Bypass, Generation & Server Verification
- **Root Cause:** 
  1. `OTPVerificationPage.tsx` explicitly allowed `if (otp === '123456') proceedToRegister()`.
  2. If the email service was unreachable, the page displayed instructions to use `123456` or bypass OTP.
  3. `email-service/src/index.js` generated codes using pseudo-random `Math.random()`, defined `hashOTP(otp) => otp` without hashing, and keyed attempt counts by `storedData.otp` instead of email address.
  4. The frontend trusted a boolean `state.verifiedOTP` in React Router state without cryptographic verification from the backend.
- **Proposed Fix:**
  1. Remove all `123456` test bypasses and fail-open fallbacks.
  2. In `email-service/src/index.js`, use `crypto.randomInt(100000, 1000000)` and SHA-256 HMAC hashing.
  3. Rate limit requests and attempts keyed by normalized email (`max 5 attempts`, `10-minute expiry`, `60-second resend cooldown`).
  4. On successful OTP verification, return a signed server token `verificationToken` (`HMAC_SHA256(email + ":" + timestamp, secret)`).
  5. Require `verificationToken` upon account creation or integrate directly with Supabase native email verification.

---

### 3.3 SEC-02: Plaintext Password Exposure in Navigation State
- **Root Cause:** `RegistrationPage.tsx` routed to `/verify-otp` passing `{ fullName, password, role }` inside `location.state`. This exposes plaintext credentials in browser session history and in-memory routing logs.
- **Proposed Fix:** Keep pending registration state in a short-lived in-memory store or verify email first before collecting passwords. Prevent passwords from ever being serialized into browser history.

---

### 3.4 DB-01 & DB-02: Migration Ordering & Role Provisioning
- **Root Cause:**
  1. Migrations `20261018000002` and `20261018000003` declare RLS policies querying `public.physiotherapist_patient_assignments`, but that table is created in `20261018000004`. Clean deployments fail.
  2. In `20261017000000_initial_schema.sql`, `handle_new_user()` trigger inserts `profiles` without assigning `role`, causing all physiotherapists to default to `role = 'patient'`.
- **Proposed Fix:**
  1. Add a safe consolidation migration `20261020000007_consolidate_schema_and_roles.sql` that fixes table ordering, updates `handle_new_user()` to parse `(new.raw_user_meta_data ->> 'role')::public.user_role`, and creates the atomic session persistence RPC.

---

### 3.5 DB-03: Non-Atomic Session and Repetition Persistence
- **Root Cause:** `SupabaseBackend.saveSession()` executes an `insert` on `exercise_sessions`, followed by a separate `insert` on `reps`. If the second insert fails (e.g. network drop or constraint violation), the session remains orphaned in PostgreSQL with zero reps.
- **Proposed Fix:**
  1. Define a PostgreSQL function `save_exercise_session_atomic(session_data jsonb, reps_data jsonb)` that performs both inserts inside a single database transaction.
  2. Update `supabaseBackend.ts` to call this RPC, returning full session and repetition records atomically.

---

### 3.6 ARC-01: Silent Production Fallback
- **Root Cause:** `frontend/src/data/index.ts` checked `url && anonKey ? new SupabaseBackend() : new DemoBackend()`. In production environments with misconfigured environment variables, data was silently saved to `localStorage`.
- **Proposed Fix:** Require explicit `VITE_DEMO_MODE=true` to enable `DemoBackend`. In production builds (`import.meta.env.PROD`), throw a descriptive configuration error if Supabase credentials are missing.

---

## 4. Next Implementation Steps

1. **Step 1:** Rebuild and harden `frontend/src/exercise/bicepCurl.ts` and verify all tests pass (`npm test`).
2. **Step 2:** Harden `email-service/src/index.js` (crypto random, HMAC tokens, strict rate limiting, zero bypasses).
3. **Step 3:** Update `OTPVerificationPage.tsx` and `RegistrationPage.tsx` to remove bypasses and secure navigation state.
4. **Step 4:** Deploy database migration for atomic session persistence and role trigger fix.
5. **Step 5:** Update `supabaseBackend.ts` to use atomic RPC and eliminate silent demo fallback.
6. **Step 6:** Polish UI/UX across dashboard, review queue, and exercise page with clinical teal healthcare styling.
7. **Step 7:** Full test suite execution and verification.
