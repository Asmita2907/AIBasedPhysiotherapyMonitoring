import { describe, expect, it } from 'vitest'
import { countCompletedReviews, countPendingReviews, isRepPendingReview, isRepReviewed, sessionReviewStatus } from './reviewStatus'
import type { RepRecord } from './types'

function rep(overrides: Partial<RepRecord>): RepRecord {
  return {
    id: 'r1',
    session_id: 's1',
    patient_id: 'p1',
    rep_index: 1,
    is_correct: false,
    confidence: 0.5,
    needs_review: true,
    feedback: [],
    metrics: { minElbowAngle: 40, maxElbowAngle: 160, maxShoulderAngle: 10, durationMs: 1000, visibility: 1, trackedFraction: 1, aspect: 1.3, jitter: 0 },
    frames: null,
    review_status: 'pending',
    assigned_physio_id: 'physio',
    created_at: '2026-01-01T00:00:00.000Z',
    review: null,
    ...overrides,
  }
}

describe('review status helpers', () => {
  it('keeps a flagged repetition pending until a review exists', () => {
    const pending = rep({ review_status: 'pending' })
    expect(isRepPendingReview(pending)).toBe(true)
    expect(isRepReviewed(pending)).toBe(false)
  })

  it('treats a saved review as reviewed even if status was not updated', () => {
    const saved = rep({
      review_status: 'pending',
      review: { id: 'rev', rep_id: 'r1', physio_id: 'physio', verdict: 'correct', comment: 'Good', created_at: '2026-01-02T00:00:00.000Z' },
    })
    expect(isRepPendingReview(saved)).toBe(false)
    expect(isRepReviewed(saved)).toBe(true)
  })

  it('does not mark a whole session reviewed when only one repetition is reviewed', () => {
    const reps = [
      rep({ id: 'a', review_status: 'reviewed', review: { id: 'rev', rep_id: 'a', physio_id: 'physio', verdict: 'correct', comment: '', created_at: '2026-01-02T00:00:00.000Z' } }),
      rep({ id: 'b', rep_index: 2, review_status: 'pending' }),
    ]
    expect(sessionReviewStatus(reps)).toBe('pending')
    expect(countPendingReviews(reps)).toBe(1)
    expect(countCompletedReviews(reps)).toBe(1)
  })

  it('marks a session reviewed only after every flagged repetition is reviewed', () => {
    const reps = [
      rep({ id: 'a', review_status: 'reviewed' }),
      rep({ id: 'b', rep_index: 2, review_status: 'reviewed' }),
    ]
    expect(sessionReviewStatus(reps)).toBe('reviewed')
  })

  it('does not treat unflagged repetitions as pending reviews', () => {
    const reps = [rep({ needs_review: false, review_status: 'not_required' })]
    expect(sessionReviewStatus(reps)).toBe('not_required')
    expect(countPendingReviews(reps)).toBe(0)
  })
})
