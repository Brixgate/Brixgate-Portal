import Link from 'next/link'
import { SectionCard, SectionEmpty, SectionError, SectionLoading } from '@/components/shared/SectionCard'
import { type Cohort, type PaymentOverview, type Program, sumByCurrency } from '@/lib/admin/overview'
import { dateWAT, moneyMix } from '@/lib/format'

interface OpenCohortsProps {
  cohorts: Cohort[]
  programs: Program[]
  overviews: Map<number, PaymentOverview>
  loading: boolean
  error: boolean
  onRetry: () => void
}

const DAY = 86_400_000

function stillToCollect(o: PaymentOverview): string {
  const owed = sumByCurrency(o.students, 'outstanding_amount')
  return Object.values(owed).some((v) => v > 0) ? `${moneyMix(owed)} to collect` : 'Nothing to collect'
}

/** How far through its dates a cohort is, 0–1. */
function progress(c: Cohort, now: number): number {
  const start = new Date(c.start_date).getTime()
  const end = new Date(c.end_date).getTime() + DAY
  if (!(end > start)) return 0
  return Math.min(1, Math.max(0, (now - start) / (end - start)))
}

function CohortTrack({ cohort, now }: { cohort: Cohort; now: number }) {
  const p = progress(cohort, now)
  const label = p === 0 ? 'Not started' : p === 1 ? 'Past its end date' : `${Math.round(p * 100)}% of the way through`
  return (
    <div className="grid gap-1.5">
      <div className="relative h-1.5 rounded-full bg-sunken" role="img" aria-label={`${dateWAT(cohort.start_date)} to ${dateWAT(cohort.end_date)}. ${label}.`}>
        <div className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: `${p * 100}%` }} />
        {p > 0 && p < 1 && (
          <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand ring-2 ring-surface" style={{ left: `${p * 100}%` }} aria-hidden />
        )}
      </div>
      <div className="flex justify-between text-xs text-ink-tertiary">
        <span>{dateWAT(cohort.start_date, { weekday: false })}</span>
        <span>{p === 1 ? 'Ended' : 'Closes'} {dateWAT(cohort.end_date, { weekday: false })}</span>
      </div>
    </div>
  )
}

export function OpenCohorts({ cohorts, programs, overviews, loading, error, onRetry }: OpenCohortsProps) {
  const now = Date.now()
  const programName = (id: number) => programs.find((p) => p.id === id)?.title ?? 'Programme'
  const shown = [...cohorts].sort((a, b) => a.start_date.localeCompare(b.start_date)).slice(0, 6)

  return (
    <SectionCard
      title="Open cohorts"
      description="Each line runs from start to closure. The red dot is today. Money is shown per currency."
      action={<Link href="/admin/cohorts" className="text-[13px] font-medium text-ink underline-offset-4 hover:underline">All cohorts</Link>}
    >
      {loading ? <SectionLoading rows={3} /> : error ? <SectionError what="cohorts" onRetry={onRetry} /> : !shown.length ? (
        <SectionEmpty>No open cohorts right now. New cohorts show here once they’re created.</SectionEmpty>
      ) : (
        <ul>
          {shown.map((c) => {
            const o = overviews.get(c.id)
            const students = o?.totals.students ?? 0
            return (
              <li key={c.id} className="border-b border-border-subtle last:border-b-0">
                <Link href={`/admin/cohorts/${c.id}`} className="grid items-center gap-x-6 gap-y-3 px-5 py-4 hover:bg-surface-subtle md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_minmax(0,0.9fr)]">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">{c.title}</span>
                    <span className="block truncate text-xs text-ink-tertiary">{programName(c.program_id)} · {students} student{students === 1 ? '' : 's'}</span>
                  </span>
                  <CohortTrack cohort={c} now={now} />
                  <span className="text-right">
                    <span className="block text-sm font-medium tabular-nums text-ink">{o ? moneyMix(sumByCurrency(o.students, 'amount_paid')) : '—'}</span>
                    <span className="block text-xs text-ink-tertiary">{o ? stillToCollect(o) : 'Payments not loaded'}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </SectionCard>
  )
}
