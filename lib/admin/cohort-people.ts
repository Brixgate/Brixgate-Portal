import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient, unwrap } from '@/lib/api-client'
import type { StatusTone } from '@/components/shared/StatusBadge'

// Field names as the old People tab read them (members + cohort enrolments), with the
// same fallbacks. Enrolment fields were also seen in a real dev response (Wed 2 Dec 2026).

interface ApiUser { id?: number; name?: string; first_name?: string; last_name?: string; email?: string }
interface ApiMember { id: number; role?: string; status?: string; membership_status?: string; membershipStatus?: string; user?: ApiUser }
interface ApiEnrolment {
  id: number
  user?: ApiUser
  enrollment_type?: string
  seats_purchased?: number | null
  seats_used?: number | null
  status?: string
  completion_status?: string
  created_at?: string
}

export interface PersonRow {
  key: string
  userId: number | null
  name: string
  email: string
  role: string // STUDENT, INSTRUCTOR, ADMIN, TEAM_LEAD… ('' when unknown)
  plan: string // INDIVIDUAL, TEAM, CORPORATE…, or TEAM MEMBER for members with no enrolment
  seatsPurchased: number | null
  seatsUsed: number | null
  status: string
  progress: string // NOT_STARTED, IN_PROGRESS, COMPLETED ('' for members with no enrolment)
  joinedAt: string | null
}

const nameOf = (u?: ApiUser) => u?.name || `${u?.first_name ?? ''} ${u?.last_name ?? ''}`.trim() || u?.email || 'Unknown'

/** Same two requests as before. Partial data is kept if only one fails. */
export function useCohortPeople(cohortId: string) {
  return useQuery({
    queryKey: ['admin', 'cohorts', cohortId, 'people'],
    queryFn: async () => {
      const [m, e] = await Promise.allSettled([
        apiClient.get(`/admin/cohorts/${cohortId}/members?size=100`),
        apiClient.get(`/admin/cohort-enrollments?cohort_id=${cohortId}&size=100`),
      ])
      if (m.status === 'rejected' && e.status === 'rejected') throw m.reason
      const members = m.status === 'fulfilled' ? unwrap<{ members?: ApiMember[] }>(m.value.data)?.members ?? [] : []
      const enrolData = e.status === 'fulfilled' ? unwrap<{ enrollments?: ApiEnrolment[]; pagination?: { total_elements?: number } }>(e.value.data) : null
      const enrolments = enrolData?.enrollments ?? []

      const roleByEmail = new Map(members.filter((x) => x.user?.email).map((x) => [x.user!.email!, x.role ?? '']))
      const rows: PersonRow[] = enrolments.map((x) => ({
        key: `e-${x.id}`,
        userId: x.user?.id ?? null,
        name: nameOf(x.user),
        email: x.user?.email ?? '',
        role: roleByEmail.get(x.user?.email ?? '') ?? '',
        plan: (x.enrollment_type ?? 'INDIVIDUAL').toUpperCase(),
        seatsPurchased: x.seats_purchased ?? null,
        seatsUsed: x.seats_used ?? null,
        status: (x.status ?? '').toUpperCase(),
        progress: (x.completion_status ?? 'NOT_STARTED').toUpperCase(),
        joinedAt: x.created_at ?? null,
      }))
      const enrolledEmails = new Set(enrolments.map((x) => x.user?.email ?? ''))
      for (const x of members) {
        if (!x.user?.email || enrolledEmails.has(x.user.email)) continue
        rows.push({
          key: `m-${x.id}`,
          userId: x.user.id ?? null,
          name: nameOf(x.user),
          email: x.user.email,
          role: x.role ?? '',
          plan: 'TEAM MEMBER',
          seatsPurchased: null,
          seatsUsed: null,
          status: (x.status ?? x.membership_status ?? x.membershipStatus ?? '').toUpperCase(),
          progress: '',
          joinedAt: null,
        })
      }
      return {
        rows,
        partial: m.status === 'rejected' || e.status === 'rejected',
        truncated: (enrolData?.pagination?.total_elements ?? 0) > enrolments.length,
      }
    },
  })
}

export interface Expert { id: number; name: string; email: string }

/** Instructors who can be added. Was size=20 with no paging, so later experts couldn't be found. */
export function useExperts(enabled: boolean) {
  return useQuery({
    queryKey: ['experts', 'all'],
    enabled,
    queryFn: async () => {
      const res = await apiClient.get('/experts?page=1&size=100')
      const d = unwrap<{ experts?: (ApiUser & { id: number })[] }>(res.data)
      return (d?.experts ?? []).filter((x) => x.id).map((x) => ({ id: x.id, name: nameOf(x), email: x.email ?? '' }))
    },
  })
}

/** Same request as before: { user_id, role }. */
export function useAddFacilitator(cohortId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (v: { userId: number; role: 'INSTRUCTOR' | 'ADMIN' }) =>
      apiClient.post(`/admin/cohorts/${cohortId}/facilitators`, { user_id: v.userId, role: v.role }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'cohorts', cohortId, 'people'] }),
  })
}

const sentence = (s: string) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/[_ ]+/g, ' ') : '')

export const roleLabel = (r: string) => sentence(r) || 'Student'
export const planLabel = (p: string) => sentence(p)

export function statusBadge(s: string): [string, StatusTone] {
  if (['ENROLLED', 'ACTIVE'].includes(s)) return [sentence(s), 'success']
  if (s === 'PENDING') return ['Pending', 'warning']
  if (['CANCELLED', 'REMOVED', 'SUSPENDED'].includes(s)) return [sentence(s), 'danger']
  return [sentence(s) || '—', 'neutral']
}

export function progressBadge(p: string): [string, StatusTone] | null {
  if (!p) return null
  if (p === 'COMPLETED') return ['Completed', 'success']
  if (p === 'IN_PROGRESS') return ['In progress', 'info']
  return [sentence(p), 'neutral']
}

export const isFacilitator = (r: PersonRow) => ['INSTRUCTOR', 'ADMIN'].includes(r.role.toUpperCase())
