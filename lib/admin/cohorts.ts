import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query'
import { apiClient, unwrap } from '@/lib/api-client'
import type { Cohort } from '@/lib/admin/overview'
import type { StatusTone } from '@/components/shared/StatusBadge'

// GET /admin/cohorts/{id} → { cohort: {...} } (fields read on dev, Wed 2 Dec 2026).
export interface CohortDetail extends Cohort {
  max_students?: number | null
  total_students?: number | null
  total_instructors?: number | null
}

/** Student counts for the cohorts on screen (the list endpoint doesn't include them). */
export function useCohortCounts(cohorts: Cohort[]) {
  return useQueries({
    queries: cohorts.map((c) => ({
      queryKey: ['admin', 'cohorts', c.id, 'detail'],
      queryFn: async () => {
        const res = await apiClient.get(`/admin/cohorts/${c.id}`)
        const d = unwrap<{ cohort?: CohortDetail } & CohortDetail>(res.data)
        return d.cohort ?? d
      },
    })),
    combine: (results) => new Map(results.flatMap((r) => (r.data ? [[r.data.id, r.data] as const] : []))),
  })
}

export interface NewCohort {
  programId: string
  title: string
  startDate: string
  endDate: string
  admissionStart: string
  admissionEnd: string
  learningFormat: string
  frequency: string
  maxStudents: number
  status: 'UPCOMING' | 'OPEN'
  description: string
}

/** "4 Weeks", "11 Weeks 4 Days" — the format the programme page already saves. */
export function durationLabel(start: string, end: string): string {
  if (!start || !end) return ''
  const days = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000)
  if (days <= 0) return ''
  const weeks = Math.floor(days / 7)
  const rem = days % 7
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
  if (weeks === 0) return plural(days, 'Day')
  return rem === 0 ? plural(weeks, 'Week') : `${plural(weeks, 'Week')} ${plural(rem, 'Day')}`
}

/** "01 May 2026 - 30 May 2026", as the programme page saves admission_period. */
function admissionPeriod(start: string, end: string): string {
  if (!start || !end) return ''
  const fmt = (d: string) => new Date(d).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' })
  return `${fmt(start)} - ${fmt(end)}`
}

/** Same request and field names as the programme page's "New cohort" form. */
export function useCreateCohort() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (c: NewCohort) => {
      const duration = durationLabel(c.startDate, c.endDate)
      const admission = admissionPeriod(c.admissionStart, c.admissionEnd)
      await apiClient.post(`/admin/programs/${c.programId}/cohorts`, {
        title: c.title.trim(),
        startDate: c.startDate, start_date: c.startDate,
        endDate: c.endDate, end_date: c.endDate,
        status: c.status,
        maxStudents: c.maxStudents, max_students: c.maxStudents,
        learningFormat: c.learningFormat || undefined, learning_format: c.learningFormat || undefined,
        frequency: c.frequency || undefined,
        description: c.description.trim() || undefined,
        duration: duration || undefined,
        admission_period: admission || undefined,
      })
    },
    onSuccess: (_, c) => queryClient.invalidateQueries({ queryKey: ['admin', 'programs', Number(c.programId), 'cohorts'] }),
  })
}

const STATUS: Record<string, [string, StatusTone]> = {
  OPEN: ['Open', 'success'], UPCOMING: ['Upcoming', 'info'], CLOSED: ['Closed', 'neutral'],
}
export const cohortStatus = (s: string): [string, StatusTone] =>
  STATUS[s.toUpperCase()] ?? [s.charAt(0) + s.slice(1).toLowerCase(), 'neutral']

/** Where a cohort is in time: "Starts Mon 11 Jan", "Week 3 of 10", "Ended". */
export function cohortTiming(c: Cohort, now = Date.now()) {
  const start = new Date(c.start_date).getTime()
  const end = new Date(c.end_date).getTime() + 86_400_000
  const total = Math.max(1, Math.round((end - start) / 604_800_000))
  if (now < start) return { progress: 0, phase: 'before' as const, week: 0, weeks: total }
  if (now >= end) return { progress: 1, phase: 'after' as const, week: total, weeks: total }
  const week = Math.min(total, Math.floor((now - start) / 604_800_000) + 1)
  return { progress: (now - start) / (end - start), phase: 'during' as const, week, weeks: total }
}
