import { cohortTiming } from '@/lib/admin/cohorts'
import { isOverdue, outstanding, type StudentPayment } from '@/lib/admin/cohort-payments'
import { dateWAT } from '@/lib/format'
import { cn } from '@/lib/utils'

const DAY = 86_400_000

interface DueGroup { date: string; students: number; overdue: number }

/** Students who still owe, grouped by the date their next payment is due. */
function dueGroups(rows: StudentPayment[]): DueGroup[] {
  const map = new Map<string, DueGroup>()
  for (const s of rows) {
    if (!s.next_due_date || outstanding(s) <= 0) continue
    const date = s.next_due_date.slice(0, 10)
    const g = map.get(date) ?? { date, students: 0, overdue: 0 }
    g.students += 1
    if (isOverdue(s)) g.overdue += 1
    map.set(date, g)
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * CohortTrack: the cohort from start to closure, one segment per week, a red Today marker and
 * the dates students' next payments fall due. Due dates come from the payment overview
 * (next_due_date per student); the API has no cohort-level installment schedule.
 */
export function CohortTimeline({ start, end, payments, now = Date.now() }: { start: string; end: string; payments: StudentPayment[]; now?: number }) {
  const t = cohortTiming({ start_date: start, end_date: end, id: 0, title: '', program_id: 0, status: '' }, now)
  const from = new Date(start).getTime()
  const to = new Date(end).getTime() + DAY
  const at = (iso: string) => Math.min(1, Math.max(0, (new Date(iso).getTime() - from) / (to - from)))
  const groups = dueGroups(payments)
  const inRange = groups.filter((g) => { const x = new Date(g.date).getTime(); return x >= from && x <= to })
  const today = t.phase === 'during' ? t.progress : null
  const heading = t.phase === 'before' ? `Starts ${dateWAT(start)}` : t.phase === 'after' ? `Ended ${dateWAT(end)}` : `Week ${t.week} of ${t.weeks}`

  return (
    <section aria-label="Cohort timeline" className="rounded-lg border border-border bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="type-section-title text-ink">{heading}</h2>
        <p className="text-[13px] text-ink-tertiary">{dateWAT(start)} – {dateWAT(end)}</p>
      </div>
      <div className="relative mt-5">
        <ol className="grid gap-1" style={{ gridTemplateColumns: `repeat(${t.weeks}, minmax(0, 1fr))` }}>
          {Array.from({ length: t.weeks }, (_, i) => {
            const done = t.phase === 'after' || (t.phase === 'during' && i + 1 < t.week)
            const current = t.phase === 'during' && i + 1 === t.week
            return (
              <li key={i} className="grid gap-1.5">
                <span className={cn('h-1.5 rounded-full', done ? 'bg-ink' : current ? 'bg-ink-tertiary' : 'bg-sunken')} aria-hidden />
                <span className={cn('text-xs tabular-nums', current ? 'font-medium text-ink' : 'text-ink-tertiary')}>
                  <span className="sr-only">Week </span>W{i + 1}{current && <span className="sr-only"> (this week)</span>}
                </span>
              </li>
            )
          })}
        </ol>
        {today !== null && (
          <span className="absolute -top-1 size-3.5 -translate-x-1/2 rounded-full bg-brand ring-2 ring-surface" style={{ left: `${today * 100}%` }} title="Today" aria-hidden />
        )}
        {inRange.map((g) => (
          <span key={g.date} className={cn('absolute -top-0.5 h-2.5 w-0.5 -translate-x-1/2 rounded-full', g.overdue ? 'bg-danger' : 'bg-tone-2-fg')}
            style={{ left: `${at(g.date) * 100}%` }} title={`Payments due ${dateWAT(g.date)}`} aria-hidden />
        ))}
      </div>
      {groups.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-border-subtle pt-4 text-[13px]">
          {groups.slice(0, 4).map((g) => (
            <li key={g.date} className="flex items-center gap-2">
              <span className={cn('size-2 rounded-full', g.overdue ? 'bg-danger' : 'bg-tone-2-fg')} aria-hidden />
              <span className="text-ink">Due {dateWAT(g.date)}</span>
              <span className={g.overdue ? 'font-medium text-danger-text' : 'text-ink-tertiary'}>
                {g.overdue ? `${g.overdue} overdue` : new Date(g.date).getTime() < now ? `${g.students} past due` : `${g.students} student${g.students === 1 ? '' : 's'}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
