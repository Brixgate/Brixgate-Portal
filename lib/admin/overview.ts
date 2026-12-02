import { useQueries, useQuery } from '@tanstack/react-query'
import { apiClient, unwrap } from '@/lib/api-client'

// Field names below were read from real dev responses on Wed 2 Dec 2026.

interface Paginated { pagination?: { total_elements?: number } }

export interface Program { id: number; title: string; level?: string }
export interface Cohort {
  id: number
  program_id: number
  title: string
  status: string
  start_date: string
  end_date: string
}
export interface CohortStudent {
  amount_paid: number
  outstanding_amount: number
  ought_to_pay: number
  currency: string
}
export interface PaymentOverview { cohort_id: number; students: CohortStudent[]; totals: { students: number } }
export interface Payment {
  id: number
  amount_paid: number
  payable_amount?: number | null
  currency_paid?: string | null
  payable_currency?: string | null
  payment_status: string
  payment_date: string | null
  created_at: string
  user?: { name?: string; email?: string } | null
}
export interface ExpertApplication { id: number; first_name: string; last_name: string; primary_field: string; created_at: string }
export interface TeamRequest { id: number; organization_name: string; team_size: string; created_at: string }

async function get<T>(url: string): Promise<T> {
  const res = await apiClient.get(url)
  return unwrap<T>(res.data)
}

const total = (d: Paginated | undefined) => d?.pagination?.total_elements ?? 0

export function usePrograms() {
  return useQuery({
    queryKey: ['admin', 'programs', 'all'],
    queryFn: async () => (await get<{ programs?: Program[] }>('/admin/programs?page=1&size=100')).programs ?? [],
  })
}

/** Every cohort of every programme. Cohorts are only listed per programme. */
export function useAllCohorts(programs: Program[] | undefined) {
  return useQueries({
    queries: (programs ?? []).map((p) => ({
      queryKey: ['admin', 'programs', p.id, 'cohorts'],
      queryFn: async () => (await get<{ cohorts?: Cohort[] }>(`/admin/programs/${p.id}/cohorts?page=1&size=100`)).cohorts ?? [],
    })),
    combine: (results) => ({
      data: results.flatMap((r) => r.data ?? []),
      isPending: results.some((r) => r.isPending),
      isError: results.some((r) => r.isError),
      refetch: () => results.forEach((r) => r.refetch()),
    }),
  })
}

/** Cohorts of one programme (only fetched once a programme is chosen). */
export function useProgramCohorts(programId: string) {
  return useQuery({
    queryKey: ['admin', 'programs', Number(programId), 'cohorts'],
    enabled: Boolean(programId),
    queryFn: async () => (await get<{ cohorts?: Cohort[] }>(`/admin/programs/${programId}/cohorts?page=1&size=100`)).cohorts ?? [],
  })
}

export function usePaymentOverviews(cohorts: Cohort[]) {
  return useQueries({
    queries: cohorts.map((c) => ({
      queryKey: ['admin', 'cohorts', c.id, 'payment-overview'],
      queryFn: () => get<PaymentOverview>(`/admin/cohorts/${c.id}/payment-overview`),
    })),
    combine: (results) => ({
      byCohort: new Map(results.flatMap((r) => (r.data ? [[r.data.cohort_id, r.data] as const] : []))),
      isPending: results.some((r) => r.isPending),
      isError: results.some((r) => r.isError),
      refetch: () => results.forEach((r) => r.refetch()),
    }),
  })
}

export function useEnrolmentCount() {
  return useQuery({
    queryKey: ['admin', 'cohort-enrollments', 'count'],
    queryFn: async () => total(await get<Paginated>('/admin/cohort-enrollments?page=1&size=1')),
  })
}

export function useRecentPayments() {
  return useQuery({
    queryKey: ['admin', 'payments', 'recent'],
    queryFn: async () => (await get<{ payments?: Payment[] }>('/admin/payments?page=1&size=4')).payments ?? [],
  })
}

export function useWaitingApplications() {
  return useQuery({
    queryKey: ['admin', 'applications', 'waiting'],
    queryFn: async () => {
      const [experts, teams] = await Promise.all([
        get<Paginated & { applications?: ExpertApplication[] }>('/admin/expert-applications?page=1&size=5&status=SUBMITTED'),
        get<Paginated & { requests?: TeamRequest[] }>('/admin/organization-requests?page=1&size=5&status=SUBMITTED'),
      ])
      return {
        experts: experts.applications ?? [],
        teams: teams.requests ?? [],
        expertTotal: total(experts),
        teamTotal: total(teams),
      }
    },
  })
}

/** Cohorts still running or about to start (anything not closed). */
export function isOpenCohort(c: Cohort): boolean {
  return !['CLOSED', 'COMPLETED', 'CANCELLED', 'ARCHIVED'].includes(c.status.toUpperCase())
}

// Sum per currency ourselves: the API's cohort totals add NGN and USD together.
// Students with no currency are counted as NGN, as the old screens did.
export function sumByCurrency(students: CohortStudent[], field: 'amount_paid' | 'outstanding_amount') {
  return students.reduce<Record<string, number>>((acc, s) => {
    acc[s.currency || 'NGN'] = (acc[s.currency || 'NGN'] ?? 0) + (s[field] ?? 0)
    return acc
  }, {})
}
