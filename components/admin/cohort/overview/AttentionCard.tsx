import Link from 'next/link'
import { SectionCard, SectionEmpty, SectionLoading } from '@/components/shared/SectionCard'
import { isOverdue, outstanding, totalsByCurrency, type StudentPayment } from '@/lib/admin/cohort-payments'
import type { CohortSchedule } from '@/lib/admin/cohort-schedule'
import type { PersonRow } from '@/lib/admin/cohort-people'
import { dateWAT, moneyMix } from '@/lib/format'
import { Icons } from '@/lib/icons'

interface Item { key: string; title: string; detail: string; href: string; action: string }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** What needs an admin's hand today: overdue payments, past sessions left open, pending enrolments. */
export function AttentionCard({ payments, sessions, people, loading, href }: {
  payments: StudentPayment[]; sessions: CohortSchedule[]; people: PersonRow[]; loading: boolean; href: (seg: string, query?: string) => string
}) {
  const now = Date.now()
  const items: Item[] = []

  const overdue = payments.filter(isOverdue)
  if (overdue.length) {
    const earliest = overdue.map((s) => s.next_due_date).filter(Boolean).sort()[0]
    items.push({
      key: 'overdue',
      title: `${plural(overdue.length, 'student is', 'students are')} overdue`,
      detail: `${moneyMix(totalsByCurrency(overdue, outstanding))} still owed${earliest ? `, earliest due ${dateWAT(earliest)}` : ''}`,
      href: href('payments', 'show=overdue'),
      action: 'Review',
    })
  }

  const open = sessions.filter((s) => {
    const endsAt = new Date(s.end_datetime ?? s.start_datetime ?? 0).getTime()
    return endsAt > 0 && endsAt < now && ['', 'SCHEDULED'].includes((s.status ?? '').toUpperCase())
  })
  if (open.length) {
    const last = open[open.length - 1]
    items.push({
      key: 'sessions',
      title: `${plural(open.length, 'past session has', 'past sessions have')} no status`,
      detail: `${last.start_datetime ? `${dateWAT(last.start_datetime)} · ` : ''}mark ${open.length === 1 ? 'it' : 'them'} completed or cancelled`,
      href: href('schedule'),
      action: 'Open schedule',
    })
  }

  const pending = people.filter((p) => p.status === 'PENDING')
  if (pending.length) {
    items.push({
      key: 'pending',
      title: `${plural(pending.length, 'enrolment is', 'enrolments are')} pending`,
      detail: pending.length === 1 ? `${pending[0].name} hasn’t finished paying` : `${pending.slice(0, 2).map((p) => p.name).join(', ')}${pending.length > 2 ? ` and ${pending.length - 2} more` : ''}`,
      href: href('people'),
      action: 'View',
    })
  }

  return (
    <SectionCard title="Needs attention">
      {loading ? <SectionLoading rows={2} /> : !items.length ? (
        <SectionEmpty>Nothing needs you right now: no overdue payments, open sessions or pending enrolments.</SectionEmpty>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {items.map((i) => (
            <li key={i.key} className="flex items-center gap-3 px-5 py-3.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-md bg-brand-tint text-danger" aria-hidden><Icons.warning size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{i.title}</span>
                <span className="block truncate text-[13px] text-ink-tertiary">{i.detail}</span>
              </span>
              <Link href={i.href} className="shrink-0 text-[13px] font-medium text-ink underline-offset-4 hover:underline">{i.action}</Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}
