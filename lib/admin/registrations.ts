import { apiClient, unwrap } from '@/lib/api-client'

// Field names mapped from a real GET /admin/waitlist?source=ACCESS_FEE_PAGE response (prod, Wed 9 Dec 2026).

export interface AccessFeePayment {
  id?: number
  payable_currency?: string
  total_amount?: number
  payable_amount?: number
  amount_paid?: number
  currency_paid?: string
  payment_method?: string
  payment_status?: string
  brixgate_reference?: string
  payment_reference?: string
  payment_date?: string
  created_at?: string
}

export interface Registration {
  id: number
  user_id?: number
  name?: string
  email: string
  full_phone_number?: string
  program_id?: number
  program_name?: string
  source?: string
  status?: string
  access_fee_status?: string
  access_fee_page_key?: string
  access_fee_payment?: AccessFeePayment | null
  created_at?: string
  user?: {
    name?: string
    current_role?: string
    full_phone_number?: string
  } | null
}

export interface Pagination {
  page?: number
  size?: number
  total_elements?: number
  total_pages?: number
  has_next?: boolean
}

export interface WaitlistPage {
  list: Registration[]
  pagination: Pagination | null
}

export async function fetchRegistrationsPage(params: Record<string, string>): Promise<WaitlistPage> {
  const qs = new URLSearchParams({ source: 'ACCESS_FEE_PAGE', ...params })
  const res = await apiClient.get(`/admin/waitlist?${qs}`)
  const data = unwrap<{ waitlist?: Registration[]; pagination?: Pagination }>(res.data)
  return { list: data?.waitlist ?? [], pagination: data?.pagination ?? null }
}

/** Pages through every access-fee registration (size 100). */
export async function fetchAllRegistrations(params: Record<string, string> = {}): Promise<Registration[]> {
  const all: Registration[] = []
  for (let pg = 1; pg <= 200; pg++) {
    const { list, pagination } = await fetchRegistrationsPage({ ...params, page: String(pg), size: '100' })
    all.push(...list)
    if (!pagination?.has_next || list.length === 0) break
  }
  return all
}

// ── Field helpers ────────────────────────────────────────────────────────────
export const regName = (r: Registration) => r.name || r.user?.name || r.email
export const regPhone = (r: Registration) => r.full_phone_number || r.user?.full_phone_number || ''
export const regRole = (r: Registration) => r.user?.current_role ?? ''
export const regStatus = (r: Registration) =>
  (r.access_fee_status ?? r.access_fee_payment?.payment_status ?? '').toUpperCase()
/** Brixgate's own reference (BGA_…); used for requery and support. */
export const regReference = (r: Registration) =>
  r.access_fee_payment?.brixgate_reference ?? r.access_fee_payment?.payment_reference ?? ''

/** Amount actually paid when paid; otherwise the amount that was due. */
export function regAmount(r: Registration): { amount?: number; currency?: string; paid: boolean } {
  const p = r.access_fee_payment
  if (!p) return { paid: false }
  if (p.amount_paid !== undefined && p.amount_paid !== null)
    return { amount: Number(p.amount_paid), currency: p.currency_paid ?? p.payable_currency, paid: true }
  return { amount: p.payable_amount ?? p.total_amount, currency: p.payable_currency, paid: false }
}

export function fmtAmount(amount?: number, currency?: string) {
  if (amount === undefined || amount === null || Number.isNaN(amount)) return '—'
  const sym: Record<string, string> = { NGN: '₦', USD: '$', GBP: '£' }
  return `${sym[currency?.toUpperCase() ?? ''] ?? ''}${Number(amount).toLocaleString('en-NG')}`
}

export function formatDate(d?: string) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos',
  }).replace(/,/g, '')
}

export function formatDateTime(d?: string) {
  if (!d) return '—'
  const t = new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' })
  return `${formatDate(d)}, ${t} WAT`
}

export function getInitials(name: string) {
  const parts = (name || '?').trim().split(/\s+/)
  if (parts.length === 1) return (parts[0][0] ?? '?').toUpperCase()
  return ((parts[0][0] ?? '') + (parts[parts.length - 1][0] ?? '')).toUpperCase()
}

/** Merges a GET /waitlist/access-fee-payments/{reference} reply ({ payment, access_granted }) into a row. */
export function mergeRequery(r: Registration, reply: unknown): Registration {
  const payment = (reply as { payment?: AccessFeePayment } | null)?.payment
  if (!payment) return r
  return {
    ...r,
    access_fee_payment: { ...(r.access_fee_payment ?? {}), ...payment },
    access_fee_status: payment.payment_status ?? r.access_fee_status,
  }
}

export function downloadCSV(rows: Registration[], filename: string, withProfile = false) {
  const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`
  const head = ['Name', 'Email', 'Phone', ...(withProfile ? ['What best describes you'] : []),
    'Programme', 'Payment status', 'Amount', 'Currency', 'Reference', 'Registered']
  const lines = [head.join(','), ...rows.map(r => {
    const a = regAmount(r)
    return [regName(r), r.email, regPhone(r), ...(withProfile ? [regRole(r)] : []),
      r.program_name ?? '', regStatus(r), a.amount ?? '', a.currency ?? '', regReference(r),
      formatDateTime(r.created_at)].map(esc).join(',')
  })]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
