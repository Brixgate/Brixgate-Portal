import { Skeleton } from '@/components/ui/skeleton'
import { isOverdue, isPaid, outstanding, type StudentPayment } from '@/lib/admin/cohort-payments'
import { dateWAT, moneyMix } from '@/lib/format'
import { Icons } from '@/lib/icons'
import { cn } from '@/lib/utils'

function sum(rows: StudentPayment[], pick: (s: StudentPayment) => number) {
  const t: Record<string, number> = {}
  for (const s of rows) { const c = s.currency ?? 'NGN'; t[c] = (t[c] ?? 0) + pick(s) }
  return t
}

/**
 * Totals are added up here per currency. The overview's own totals add naira and dollars
 * together (cohort 5 on dev: ₦600,000 + $150 came back as "expected 600150").
 */
export function PaymentSummary({ rows, loading }: { rows: StudentPayment[]; loading: boolean }) {
  const billed = rows.filter((s) => (s.ought_to_pay ?? 0) > 0)
  const overdue = rows.filter(isOverdue)
  const now = new Date().toISOString()
  const owing = rows.filter((s) => outstanding(s) > 0 && s.next_due_date && s.next_due_date >= now)
  const next = owing.map((s) => s.next_due_date!).sort()[0]
  const nextRows = next ? owing.filter((s) => s.next_due_date!.slice(0, 10) === next.slice(0, 10)) : []
  const expected = sum(billed, (s) => s.ought_to_pay ?? 0)
  const collected = sum(billed, (s) => s.amount_paid ?? 0)
  // A percentage only makes sense in one currency.
  const currencies = Object.keys(expected)
  const pct = currencies.length === 1 && expected[currencies[0]] ? `${Math.round(((collected[currencies[0]] ?? 0) / expected[currencies[0]]) * 100)}% of ` : ''

  const cards = [
    { label: 'Collected', icon: Icons.wallet, tone: 'bg-tone-2-bg text-tone-2-fg', value: moneyMix(collected), note: `${pct}${moneyMix(expected)} expected` },
    { label: 'Overdue', icon: Icons.warning, tone: overdue.length ? 'bg-brand-tint text-danger' : 'bg-sunken text-ink-tertiary', value: moneyMix(sum(overdue, outstanding)), note: `${overdue.length} ${overdue.length === 1 ? 'student' : 'students'}`, danger: overdue.length > 0 },
    { label: 'Next due', icon: Icons.time, tone: 'bg-tone-1-bg text-tone-1-fg', value: next ? dateWAT(next, { year: false }) : '—', note: next ? `${moneyMix(sum(nextRows, outstanding))} from ${nextRows.length} ${nextRows.length === 1 ? 'student' : 'students'}` : 'Nothing scheduled' },
    { label: 'Paid in full', icon: Icons.done, tone: 'bg-success-tint text-success', value: String(billed.filter(isPaid).length), note: `of ${billed.length} ${billed.length === 1 ? 'student' : 'students'}` },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => (
        <section key={c.label} aria-label={c.label} className="rounded-lg border border-border bg-surface p-4 shadow-card">
          <div className="flex items-center gap-2 text-[13px] text-ink-secondary">
            <span className={cn('grid size-7 place-items-center rounded-md', c.tone)}><c.icon size={16} aria-hidden /></span>{c.label}
          </div>
          {loading ? <Skeleton className="mt-3 h-7 w-28" /> : (
            <>
              <p className={cn('mt-2 font-display text-2xl font-semibold tabular-nums', c.danger && 'text-danger-text')}>{c.value}</p>
              <p className="mt-0.5 text-xs text-ink-tertiary">{c.note}</p>
            </>
          )}
        </section>
      ))}
    </div>
  )
}
