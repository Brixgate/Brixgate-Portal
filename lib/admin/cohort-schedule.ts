import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient, unwrap } from '@/lib/api-client'
import type { CohortSchedule } from '@/components/admin/cohort/legacy/ScheduleTab'
import type { StatusTone } from '@/components/shared/StatusBadge'

export type { CohortSchedule }

const key = (cohortId: string) => ['admin', 'cohorts', cohortId, 'schedules']

/** Same request as before; sorted by start time. */
export function useCohortSchedules(cohortId: string) {
  return useQuery({
    queryKey: key(cohortId),
    queryFn: async () => {
      const res = await apiClient.get(`/admin/cohort-schedules?cohortId=${cohortId}&size=100`)
      const raw = unwrap<{ schedules?: CohortSchedule[] } | CohortSchedule[]>(res.data)
      const list = Array.isArray(raw) ? raw : raw?.schedules ?? []
      return [...list].sort((a, b) => new Date(a.start_datetime ?? 0).getTime() - new Date(b.start_datetime ?? 0).getTime())
    },
  })
}

/** PATCH { status } as before. */
export function useSetSessionStatus(cohortId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => apiClient.patch(`/admin/cohort-schedules/${id}`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(cohortId) }),
  })
}

/** DELETE as before (now reports failures instead of ignoring them). */
export function useDeleteSession(cohortId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiClient.delete(`/admin/cohort-schedules/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(cohortId) }),
  })
}

export const refreshSchedules = (qc: ReturnType<typeof useQueryClient>, cohortId: string) => qc.invalidateQueries({ queryKey: key(cohortId) })

const sentence = (s: string) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : '')
export const sessionTypeLabel = (t?: string) => (t === 'Q_AND_A' ? 'Q&A' : sentence(t ?? '') || 'Session')

export function sessionStatus(s?: string): [string, StatusTone] {
  switch ((s ?? '').toUpperCase()) {
    case 'LIVE': return ['Live now', 'success']
    case 'COMPLETED': return ['Completed', 'neutral']
    case 'CANCELLED': return ['Cancelled', 'danger']
    default: return ['Scheduled', 'info']
  }
}

const DAY = 86_400_000
/** The Monday (Lagos date, WAT is UTC+1 all year) of the week containing this time, as UTC midnight of that date. */
function mondayOf(t: number): number {
  const d = new Date(t + 3_600_000)
  d.setUTCHours(0, 0, 0, 0)
  return d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY
}

export interface WeekGroup { key: number; title: string; range: [number, number]; sessions: CohortSchedule[] }

/** Groups sessions by calendar week (Mon–Sun, WAT); weeks are numbered from the cohort's start. */
export function groupByWeek(sessions: CohortSchedule[], cohortStart?: string, now = Date.now()): WeekGroup[] {
  const thisWeek = mondayOf(now)
  const first = cohortStart ? mondayOf(new Date(cohortStart).getTime()) : null
  const groups = new Map<number, WeekGroup>()
  for (const s of sessions) {
    const t = new Date(s.start_datetime ?? 0).getTime()
    const k = mondayOf(t)
    if (!groups.has(k)) {
      const n = first != null ? Math.round((k - first) / (7 * DAY)) + 1 : null
      const rel = k === thisWeek ? 'this week' : k === thisWeek - 7 * DAY ? 'last week' : k === thisWeek + 7 * DAY ? 'next week' : ''
      const title = [n && n > 0 ? `Week ${n}` : null, rel].filter(Boolean).join(' · ') || 'Week'
      groups.set(k, { key: k, title: title.charAt(0).toUpperCase() + title.slice(1), range: [k, k + 6 * DAY], sessions: [] })
    }
    groups.get(k)!.sessions.push(s)
  }
  return Array.from(groups.values()).sort((a, b) => a.key - b.key)
}
