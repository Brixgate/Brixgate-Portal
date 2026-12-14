import { StatusBadge } from '@/components/shared/StatusBadge'
import { methodLabel, payBadge, type PaymentPlan } from '@/lib/admin/cohort-payments'
import { dateWAT, money } from '@/lib/format'

const sentence = (s?: string) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_+/g, ' ') : '')

/** Installments, payments received and balance reductions for one plan. */
export function PlanHistory({ plan, currency }: { plan: PaymentPlan; currency: string }) {
  const installments = plan.installments ?? []
  const payments = (plan.payments ?? []).filter((x) => (x.payment_status ?? 'SUCCESS').toUpperCase() === 'SUCCESS')
  const adjustments = plan.price_adjustments ?? []

  return (
    <div className="grid gap-5">
      {installments.length > 0 && (
        <section aria-labelledby="ph-inst" className="grid gap-2">
          <h3 id="ph-inst" className="text-[13px] font-medium text-ink">Installments</h3>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-surface-subtle text-xs text-ink-tertiary">
                <tr>{['Installment', 'Due', 'Amount', 'Paid', 'Status'].map((h) => <th key={h} className={`px-3 py-2 font-medium ${h === 'Amount' || h === 'Paid' ? 'text-right' : ''}`}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {installments.map((i) => {
                  const [t, tone] = payBadge(i)
                  return (
                    <tr key={i.id} className="border-t border-border-subtle">
                      <td className="px-3 py-2 whitespace-nowrap">{i.installment_number} of {installments.length}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-ink-secondary">{i.due_date ? dateWAT(i.due_date, { year: false }) : '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{money(i.amount_due ?? 0, currency)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{money(i.amount_paid ?? 0, currency)}</td>
                      <td className="px-3 py-2"><StatusBadge tone={tone}>{t}</StatusBadge></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section aria-labelledby="ph-pay" className="grid gap-2">
        <h3 id="ph-pay" className="text-[13px] font-medium text-ink">Payments received</h3>
        {payments.length === 0 ? (
          <p className="text-[13px] text-ink-tertiary">No payments yet.</p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-md border border-border">
            {payments.map((x) => (
              <li key={x.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-[13px]">
                <span className="min-w-0">
                  <span className="block font-medium text-ink">{methodLabel(x.payment_method)}</span>
                  <span className="block truncate font-mono text-xs text-ink-tertiary">{x.payment_reference || x.brixgate_reference || '—'}</span>
                  {x.collection_note && <span className="block text-xs text-ink-secondary">{x.collection_note}</span>}
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-medium tabular-nums">{money(x.amount_paid ?? 0, x.currency_paid ?? currency)}</span>
                  <span className="block text-xs text-ink-tertiary">{x.payment_date || x.created_at ? dateWAT((x.payment_date || x.created_at)!) : ''}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {adjustments.length > 0 && (
        <section aria-labelledby="ph-adj" className="grid gap-2">
          <h3 id="ph-adj" className="text-[13px] font-medium text-ink">Balance reductions</h3>
          <ul className="divide-y divide-border-subtle rounded-md border border-border">
            {adjustments.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-[13px]">
                <span className="min-w-0"><span className="block font-medium">{sentence(a.type) || 'Reduction'}</span>{a.reason && <span className="block text-xs text-ink-secondary">{a.reason}</span>}</span>
                <span className="shrink-0 text-right"><span className="block tabular-nums">−{money(a.amount ?? 0, currency)}</span><span className="block text-xs text-ink-tertiary">{a.created_at ? dateWAT(a.created_at) : ''}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
