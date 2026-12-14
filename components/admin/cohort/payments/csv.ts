import { payBadge, planLabel, type StudentPayment } from '@/lib/admin/cohort-payments'
import { dateWAT } from '@/lib/format'

/** The rows on screen (after filters), amounts exactly as the API sent them. */
export function downloadPaymentsCsv(rows: StudentPayment[], cohortTitle: string) {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const head = ['Name', 'Email', 'Plan', 'Currency', 'Total', 'Paid', 'Outstanding', 'Next due', 'Status']
  const lines = [head.join(','), ...rows.map((s) => [
    s.name, s.email, planLabel(s.payment_mode), s.currency ?? 'NGN', s.ought_to_pay ?? 0, s.amount_paid ?? 0,
    s.outstanding_amount ?? 0, s.next_due_date && (s.outstanding_amount ?? 0) > 0 ? dateWAT(s.next_due_date) : '', payBadge(s)[0],
  ].map(esc).join(','))]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = `${cohortTitle.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'cohort'}-payments.csv`
  document.body.appendChild(a); a.click(); a.remove()
  URL.revokeObjectURL(href)
}
