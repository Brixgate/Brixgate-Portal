import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient, unwrap } from '@/lib/api-client'
import type { StatusTone } from '@/components/shared/StatusBadge'

// Field names from real dev responses recorded on Mon 14 Dec 2026:
// GET /admin/cohorts/{id}/payment-overview (cohorts 5 and 7), GET /admin/enrollment-payment-plans/{id}
// (plans 3, 4 and 6: full and 2-installment), GET /admin/cohorts/{id}/members?user_id=, GET /admin/users/{id}.
// Every call, payload and trigger is the same as the old Payments tab.

export interface StudentPayment {
  user_id: number
  name?: string
  email?: string
  cohort_enrollment_id?: number
  enrollment_status?: string
  enrollment_payment_plan_id?: number
  access_status?: string
  next_due_date?: string
  payment_mode?: string // FULL, FIXED_INSTALLMENT…
  currency?: string
  ought_to_pay?: number
  amount_paid?: number
  outstanding_amount?: number
  status?: string // PENDING, PARTIAL, OVERDUE, COMPLETED, PAID
}

export interface Installment {
  id: number
  installment_number?: number
  amount_due?: number
  amount_paid?: number
  outstanding_amount?: number
  due_date?: string
  grace_due_date?: string
  status?: string
  paid_at?: string
}

export interface PlanPayment {
  id: number
  amount_paid?: number
  currency_paid?: string
  payment_method?: string
  payment_status?: string
  brixgate_reference?: string
  payment_reference?: string
  collection_note?: string
  payment_date?: string
  created_at?: string
}

export interface PriceAdjustment { id: number; type?: string; amount?: number; reason?: string; created_at?: string }

export interface PaymentPlan {
  id: number
  currency?: string
  total_amount?: number
  original_amount?: number
  discount_amount?: number
  amount_paid?: number
  outstanding_amount?: number
  payment_mode?: string
  status?: string
  access_status?: string
  next_due_date?: string
  number_of_installments?: number
  installments?: Installment[]
  payments?: PlanPayment[]
  price_adjustments?: PriceAdjustment[]
}

const key = (cohortId: string) => ['admin', 'cohorts', cohortId, 'payments'] as const

export function useCohortPayments(cohortId: string) {
  return useQuery({
    queryKey: key(cohortId),
    queryFn: async () => {
      const res = await apiClient.get(`/admin/cohorts/${cohortId}/payment-overview`)
      return unwrap<{ students?: StudentPayment[] }>(res.data)?.students ?? []
    },
  })
}

/** The plan id from the overview, else the same user lookup as before (kept to this cohort). */
export function usePlanId(cohortId: string, s: StudentPayment | null) {
  return useQuery({
    queryKey: ['admin', 'payment-plan-id', cohortId, s?.user_id],
    enabled: !!s,
    queryFn: async () => {
      if (s?.enrollment_payment_plan_id) return s.enrollment_payment_plan_id
      const res = await apiClient.get(`/admin/enrollment-payment-plans?user_id=${s!.user_id}&size=5`)
      const d = unwrap<{ enrollment_payment_plans?: { id: number; cohort_id?: number }[]; plans?: { id: number; cohort_id?: number }[] }>(res.data)
      const plans = d?.enrollment_payment_plans ?? d?.plans ?? []
      return (plans.find((p) => String(p.cohort_id) === cohortId) ?? plans.find((p) => p.cohort_id == null))?.id ?? null
    },
  })
}

export function usePaymentPlan(planId: number | null | undefined) {
  return useQuery({
    queryKey: ['admin', 'payment-plan', planId],
    enabled: !!planId,
    queryFn: async () => {
      const res = await apiClient.get(`/admin/enrollment-payment-plans/${planId}`)
      return unwrap<{ enrollment_payment_plan?: PaymentPlan }>(res.data)?.enrollment_payment_plan ?? null
    },
  })
}

export interface Account { status?: number | string; last_login_at?: string; full_phone_number?: string | null }

export function useAccount(userId: number | undefined) {
  return useQuery({
    queryKey: ['admin', 'users', userId],
    enabled: !!userId,
    queryFn: async () => unwrap<{ user?: Account }>((await apiClient.get(`/admin/users/${userId}`)).data)?.user ?? null,
  })
}

export const accountActive = (a?: Account | null) => !a || a.status === 1 || a.status === '1' || a.status === 'ACTIVE'

function useRefresh(cohortId: string, planId?: number | null) {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: key(cohortId) })
    if (planId) qc.invalidateQueries({ queryKey: ['admin', 'payment-plan', planId] })
  }
}

export type PayMethod = 'BANK_TRANSFER' | 'CASH' | 'POS' | 'OTHER'

/** Same body as before: method and payment_method, a required note, optional reference and date. */
export function useRecordPayment(cohortId: string, planId: number | null | undefined) {
  const refresh = useRefresh(cohortId, planId)
  return useMutation({
    mutationFn: async (v: { amount: number; currency: string; method: PayMethod; note: string; reference: string; collectedAt: string }) => {
      const body: Record<string, unknown> = { amount: v.amount, currency: v.currency, method: v.method, payment_method: v.method, note: v.note }
      if (v.reference) body.reference = v.reference
      if (v.collectedAt) body.collected_at = new Date(v.collectedAt).toISOString()
      const res = await apiClient.post(`/admin/enrollment-payment-plans/${planId}/manual-payments`, body)
      const d = unwrap<{ enrollment_activated?: boolean; payment?: { enrollment_activated?: boolean } }>(res.data)
      return { activated: d?.enrollment_activated === true || d?.payment?.enrollment_activated === true }
    },
    onSuccess: refresh,
  })
}

export type AdjustType = 'SCHOLARSHIP' | 'DISCOUNT' | 'WAIVER' | 'CORRECTION'

export function useReduceBalance(cohortId: string, planId: number | null | undefined) {
  const refresh = useRefresh(cohortId, planId)
  return useMutation({
    mutationFn: (v: { type: AdjustType; amount: number; reason: string }) =>
      apiClient.post(`/admin/enrollment-payment-plans/${planId}/price-adjustments`, { type: v.type, amount: v.amount, reason: v.reason || v.type }),
    onSuccess: refresh,
  })
}

/** Finds the cohort member record (the overview has no member id), then posts the extra days. */
export function useExtendDeadline(cohortId: string, s: StudentPayment, planId: number | null | undefined) {
  const refresh = useRefresh(cohortId, planId)
  return useMutation({
    mutationFn: async (v: { additionalDays: number; reason: string }) => {
      const res = await apiClient.get(`/admin/cohorts/${cohortId}/members?user_id=${s.user_id}&size=100`)
      const members = unwrap<{ members?: { id: number; user_id?: number; enrollment_id?: number; user?: { id?: number } }[] }>(res.data)?.members ?? []
      const m = members.find((x) => (x.user_id ?? x.user?.id) === s.user_id || (s.cohort_enrollment_id && x.enrollment_id === s.cohort_enrollment_id))
      if (!m) throw new Error('We couldn’t find this student’s cohort membership. Refresh the page and try again.')
      return apiClient.post(`/admin/cohorts/${cohortId}/members/${m.id}/payment-grace-extension`, {
        additional_days: v.additionalDays, reason: v.reason || 'Grace period extended by admin',
      })
    },
    onSuccess: refresh,
  })
}

/** Suspends or reactivates the whole account, as the old tab did. */
export function useSetAccountStatus(userId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (status: 0 | 1) => apiClient.patch(`/admin/users/${userId}`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users', userId] }),
  })
}

// ── Labels ──────────────────────────────────────────────────────────────────

const sentence = (s?: string) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_+/g, ' ') : '')

export const outstanding = (s: StudentPayment) => s.outstanding_amount ?? 0
export const isPaid = (s: StudentPayment) => ['COMPLETED', 'PAID'].includes((s.status ?? '').toUpperCase()) || (outstanding(s) <= 0 && (s.ought_to_pay ?? 0) > 0)
export const isOverdue = (s: StudentPayment) => (s.status ?? '').toUpperCase() === 'OVERDUE'

export function payBadge(s: { status?: string; amount_paid?: number }): [string, StatusTone] {
  const st = (s.status ?? '').toUpperCase()
  if (st === 'COMPLETED' || st === 'PAID') return ['Paid', 'success']
  if (st === 'OVERDUE') return ['Overdue', 'danger']
  if (st === 'PARTIAL' || (st === 'PENDING' && (s.amount_paid ?? 0) > 0)) return ['Part paid', 'warning']
  if (st === 'PENDING') return ['Unpaid', 'neutral']
  return [sentence(st) || '—', 'neutral']
}

export function accessBadge(a?: string): [string, StatusTone] {
  const s = (a ?? '').toUpperCase()
  if (s === 'ACTIVE') return ['Active', 'success']
  if (s === 'GRACE_PERIOD') return ['Grace period', 'warning']
  if (s === 'PENDING_PAYMENT') return ['Waiting for payment', 'neutral']
  if (s.includes('SUSPEND') || s.includes('LOCK')) return [sentence(s), 'danger']
  return [sentence(s) || '—', 'neutral']
}

export function planLabel(mode?: string, count?: number) {
  const m = (mode ?? '').toUpperCase()
  if (!m || m === 'FULL') return 'Full payment'
  if (m.includes('INSTALLMENT')) return count ? `${count} installments` : 'Installments'
  return sentence(m)
}

export const methodLabel = (m?: string) => (m === 'POS' ? 'POS' : sentence(m) || 'Payment')

/** Adds a field up per currency (the overview's own totals mix naira and dollars). */
export function totalsByCurrency(rows: StudentPayment[], pick: (s: StudentPayment) => number) {
  const t: Record<string, number> = {}
  for (const s of rows) { const c = s.currency ?? 'NGN'; t[c] = (t[c] ?? 0) + pick(s) }
  return t
}
