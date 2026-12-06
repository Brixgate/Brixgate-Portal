// A student's course status, worked out from the cohort's dates.
// The enrolment's completion_status only changes when the backend updates it, so on its own
// it can say "Not Started" for weeks after a cohort has begun. Dates fix that on the portal side;
// "Completed" still comes only from the backend.

export type CourseStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'ENDED' | 'COMPLETED'

/** Today's date in Lagos as YYYY-MM-DD, so a cohort starts at midnight WAT. */
export function todayWAT(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })
}

/**
 * @param completionStatus the backend's value (NOT_STARTED, IN_PROGRESS, COMPLETED)
 * @param startDate cohort start_date, YYYY-MM-DD
 * @param endDate cohort end_date, YYYY-MM-DD
 */
export function courseStatus(completionStatus: string, startDate?: string | null, endDate?: string | null, today: string = todayWAT()): string {
  const backend = (completionStatus || 'NOT_STARTED').toUpperCase()
  if (backend === 'COMPLETED') return 'COMPLETED'
  if (!startDate) return backend // no dates: keep what the backend says
  const start = startDate.slice(0, 10)
  const end = endDate ? endDate.slice(0, 10) : null
  if (today < start) return 'NOT_STARTED'
  if (end && today > end) return 'ENDED'
  return 'IN_PROGRESS'
}
