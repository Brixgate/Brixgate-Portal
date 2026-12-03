import Link from 'next/link'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableLoading, TableMessage } from '@/components/shared/ListControls'
import { cohortStatus, cohortTiming, type CohortDetail } from '@/lib/admin/cohorts'
import type { Cohort, Program } from '@/lib/admin/overview'
import { dateWAT } from '@/lib/format'
import { cn } from '@/lib/utils'

const COLS = 5

function Progress({ c }: { c: Cohort }) {
  const t = cohortTiming(c)
  const closed = c.status.toUpperCase() === 'CLOSED'
  const note = closed ? 'Closed' : t.phase === 'before' ? `Starts ${dateWAT(c.start_date, { year: false })}` : t.phase === 'after' ? 'Past its end date' : `Week ${t.week} of ${t.weeks}`
  return (
    <div className="grid min-w-[160px] gap-1.5">
      <span className="relative block h-1.5 rounded-full bg-sunken" role="img" aria-label={note}>
        <span className={cn('absolute inset-y-0 left-0 rounded-full', closed ? 'bg-border-strong' : 'bg-chart-1')} style={{ width: `${t.progress * 100}%` }} />
        {t.phase === 'during' && !closed && (
          <i className="absolute -top-1 h-3.5 w-0.5 -translate-x-1/2 rounded-[1px] bg-brand" style={{ left: `${t.progress * 100}%` }} aria-hidden />
        )}
      </span>
      <span className="text-xs text-ink-tertiary">{note}</span>
    </div>
  )
}

export function CohortsTable({ rows, programs, counts, loading, error, onRetry, filtered }: {
  rows: Cohort[]
  programs: Program[]
  counts: Map<number, CohortDetail>
  loading: boolean
  error: boolean
  onRetry: () => void
  filtered: boolean
}) {
  const programName = (id: number) => programs.find((p) => p.id === id)?.title ?? 'Programme'
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-left text-[13px]">
        <thead className="border-b border-border-subtle bg-surface-subtle text-xs text-ink-tertiary">
          <tr>
            <th className="px-4 py-2.5 font-medium">Cohort</th>
            <th className="px-4 py-2.5 font-medium">Dates</th>
            <th className="px-4 py-2.5 font-medium">Progress</th>
            <th className="px-4 py-2.5 text-right font-medium">Students</th>
            <th className="px-4 py-2.5 font-medium">Status</th>
          </tr>
        </thead>
        {loading ? <TableLoading cols={COLS} /> : error ? (
          <TableMessage cols={COLS} onRetry={onRetry}>We couldn’t load cohorts.</TableMessage>
        ) : !rows.length ? (
          <TableMessage cols={COLS}>{filtered ? 'No cohorts match these filters.' : 'No cohorts yet. Create the first one with “New cohort”.'}</TableMessage>
        ) : (
          <tbody>
            {rows.map((c) => {
              const d = counts.get(c.id)
              const [label, tone] = cohortStatus(c.status)
              return (
                <tr key={c.id} className="relative border-b border-border-subtle last:border-b-0 hover:bg-surface-subtle">
                  <td className="px-4 py-3">
                    <Link href={`/admin/cohorts/${c.id}?programId=${c.program_id}`} className="block font-medium text-ink after:absolute after:inset-0">{c.title}</Link>
                    <span className="block text-xs text-ink-tertiary">{programName(c.program_id)}</span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-ink-secondary">
                    {dateWAT(c.start_date, { year: false })} – {dateWAT(c.end_date)}
                  </td>
                  <td className="px-4 py-3"><Progress c={c} /></td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {d ? <><span className="font-medium text-ink">{d.total_students ?? 0}</span><span className="text-ink-tertiary"> / {d.max_students ?? '—'}</span></> : <span className="text-ink-tertiary">—</span>}
                  </td>
                  <td className="px-4 py-3"><StatusBadge tone={tone}>{label}</StatusBadge></td>
                </tr>
              )
            })}
          </tbody>
        )}
      </table>
    </div>
  )
}
