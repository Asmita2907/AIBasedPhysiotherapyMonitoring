import type { RepRecord, ReviewStatus } from './types'

type ReviewableRep = Pick<RepRecord, 'needs_review' | 'review_status'> & {
  review?: RepRecord['review'] | null
}

export function isRepReviewed(rep: ReviewableRep): boolean {
  return Boolean(rep.review) || rep.review_status === 'reviewed'
}

export function isRepPendingReview(rep: ReviewableRep): boolean {
  if (!rep.needs_review) return false
  if (isRepReviewed(rep)) return false
  return rep.review_status === 'pending' || rep.review_status === 'not_required'
}

export function sessionReviewStatus(reps: ReviewableRep[]): ReviewStatus {
  if (reps.some(isRepPendingReview)) return 'pending'
  if (reps.some((rep) => rep.needs_review && isRepReviewed(rep))) return 'reviewed'
  return 'not_required'
}

export function countPendingReviews(reps: ReviewableRep[]): number {
  return reps.filter(isRepPendingReview).length
}

export function countCompletedReviews(reps: ReviewableRep[]): number {
  return reps.filter((rep) => rep.needs_review && isRepReviewed(rep)).length
}
