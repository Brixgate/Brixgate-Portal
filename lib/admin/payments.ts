import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiClient, unwrap } from '@/lib/api-client'
import type { StatusTone } from '@/components/shared/StatusBadge'

// Field names read from real dev responses, Wed 2 Dec 2026.

export interface Pagination { page: number; size: number; total_elements: number; total_pages: number; has_next: boolean; has_previous: boolean }
interface ApiUser { id?: number; name?: string; email?: string; full_phone_number?: string | null }

export interface Payment {
  id: number
  user?: ApiUser | null
  amount_paid?: number | null
  payable_amount?: number | null
  total_amount?: number | null
  currency_paid?: string | null
  payable_currency?: string | null
  payment_status: string
  payment_method?: string | null
  payment_type?: string | null
  payment_reference?: string | null
  brixgate_reference?: string | null
  transaction_id?: string | null
  payment_date?: string | null
  created_at: string
}

export interface Checkout {
  id: number
  user?: ApiUser | null
  status: string
  provider?: string | null
  currency?: string | null
  payment_mode?: string | null
  installment_role?: string | null
  brixgate_reference?: string | null
  provider_reference?: string | null
  authorization_url?: string | null
  provider_amount?: number | null
  total_amount?: number | null
  original_amount?: number | null
  discount_amount?: number | null
  coupon_value?: number | null
  wallet_applied_amount?: number | null
  program?: { id?: number; title?: string } | null
  cohort?: { id?: number; title?: string } | null
  created_at: string
  updated_at?: string | null
  expires_at?: string | null
}

export const PAGE_SIZE = 20

// The payments APIs have no name/email search. A search loads every page (other
// filters applied), matches name, email and references here, then pages locally.
async function fetchAll<T>(path: string, params: URLSearchParams, key: string): Promise<T[]> {
  const all: T[] = []
  for (let pg = 1; pg <= 100; pg++) {
    params.set('page', String(pg)); params.set('size', '100')
    const res = await apiClient.get(`${path}?${params}`)
    const d = unwrap<Record<string, unknown> & { pagination?: Pagination }>(res.data)
    const list = (d[key] as T[] | undefined) ?? []
    all.push(...list)
    if (!d.pagination?.has_next || !list.length) break
  }
  return all
}

function matches(q: string, fields: (string | null | undefined)[]): boolean {
  const hay = fields.filter(Boolean).join(' ').toLowerCase()
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))
}

function pageOf<T>(rows: T[], page: number): { rows: T[]; pagination: Pagination } {
  const total = rows.length
  const total_pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  return {
    rows: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    pagination: { page, size: PAGE_SIZE, total_elements: total, total_pages, has_next: page < total_pages, has_previous: page > 1 },
  }
}

export function usePaymentsList(page: number, type: string, status: string, q = '') {
  const term = q.trim()
  return useQuery({
    queryKey: ['admin', 'payments', 'list', page, type, status, term],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      if (term) {
        const p = new URLSearchParams()
        if (type) p.set('payment_type', type)
        if (status) p.set('status', status)
        const all = await fetchAll<Payment>('/admin/payments', p, 'payments')
        return pageOf(all.filter((x) => matches(term, [x.user?.name, x.user?.email, x.brixgate_reference, x.payment_reference, x.transaction_id])), page)
      }
      const p = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) })
      if (type) p.set('payment_type', type)
      if (status) p.set('status', status)
      const res = await apiClient.get(`/admin/payments?${p}`)
      const d = unwrap<{ payments?: Payment[]; pagination?: Pagination }>(res.data)
      return { rows: d.payments ?? [], pagination: d.pagination }
    },
  })
}

export function useCheckoutsList(page: number, programId: string, cohortId: string, status: string, q = '') {
  const term = q.trim()
  return useQuery({
    queryKey: ['admin', 'payment-intents', 'list', page, programId, cohortId, status, term],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      if (term) {
        const p = new URLSearchParams()
        if (cohortId) p.set('cohort_id', cohortId)
        else if (programId) p.set('program_id', programId)
        if (status) p.set('status', status)
        const all = await fetchAll<Checkout>('/admin/payment-intents', p, 'payment_intents')
        return pageOf(all.filter((x) => matches(term, [x.user?.name, x.user?.email, x.brixgate_reference, x.provider_reference])), page)
      }
      const p = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) })
      if (cohortId) p.set('cohort_id', cohortId)
      else if (programId) p.set('program_id', programId)
      if (status) p.set('status', status)
      const res = await apiClient.get(`/admin/payment-intents?${p}`)
      const d = unwrap<{ payment_intents?: Checkout[]; pagination?: Pagination }>(res.data)
      return { rows: d.payment_intents ?? [], pagination: d.pagination }
    },
  })
}

/** Asks Paystack/Stripe for the latest status. Same call and response handling as the old page. */
export async function requery(reference: string): Promise<string | null> {
  const res = await apiClient.get(`/payments/requery/${reference}`)
  const body = res.data as Record<string, unknown>
  const inner = (body?.data ?? body) as Record<string, unknown>
  const nested = (inner?.payment ?? inner?.transaction ?? inner?.intent ?? {}) as Record<string, unknown>
  const status = inner?.payment_status ?? inner?.status ?? nested?.payment_status ?? nested?.status
  return typeof status === 'string' ? status.toUpperCase() : null
}

// ── Display helpers ──────────────────────────────────────────────────────────

export function paymentCurrency(p: Payment): string {
  return p.currency_paid || p.payable_currency || 'NGN'
}

/** What was paid if anything was, otherwise what was attempted. */
export function paymentAmount(p: Payment): { amount: number; of: number | null } {
  const paid = p.amount_paid ?? 0
  const price = p.payable_amount || p.total_amount || 0
  if (paid > 0) return { amount: paid, of: price > paid ? price : null }
  return { amount: price, of: null }
}

export function checkoutAmount(c: Checkout): number {
  return c.provider_amount ?? c.total_amount ?? c.original_amount ?? 0
}

const PAYMENT_STATUS: Record<string, [string, StatusTone]> = {
  SUCCESS: ['Paid', 'success'], PENDING: ['Pending', 'warning'], FAILED: ['Failed', 'danger'],
}
const CHECKOUT_STATUS: Record<string, [string, StatusTone]> = {
  CREATED: ['Started', 'neutral'], INITIALIZED: ['Awaiting payment', 'warning'], PAID: ['Paid', 'success'],
  CONSUMED: ['Completed', 'success'], FAILED: ['Failed', 'danger'], EXPIRED: ['Expired', 'neutral'], CANCELLED: ['Cancelled', 'neutral'],
}
const sentence = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ')

export const paymentStatus = (s: string): [string, StatusTone] => PAYMENT_STATUS[s] ?? [sentence(s), 'neutral']
export const checkoutStatus = (s: string): [string, StatusTone] => CHECKOUT_STATUS[s] ?? [sentence(s), 'neutral']

const METHODS: Record<string, string> = { PAYSTACK: 'Paystack', STRIPE: 'Stripe', BANK_TRANSFER: 'Bank transfer' }
export const methodLabel = (m?: string | null) => (m ? METHODS[m] ?? sentence(m) : '—')
export const typeLabel = (t?: string | null) => (t ? sentence(t) : '—')

export const PAYMENT_TYPES = ['ENROLLMENT', 'ACCESS_FEE', 'CERTIFICATE', 'MEMBERSHIP']
export const PAYMENT_STATUSES = ['SUCCESS', 'PENDING', 'FAILED']
export const CHECKOUT_STATUSES = ['CREATED', 'INITIALIZED', 'PAID', 'CONSUMED', 'FAILED', 'EXPIRED', 'CANCELLED']
