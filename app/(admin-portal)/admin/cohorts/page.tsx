'use client'

import { Suspense } from 'react'
import { CohortsTable } from '@/components/admin/cohorts/CohortsTable'
import { NewCohortSheet } from '@/components/admin/cohorts/NewCohortSheet'
import { FilterSelect, Pager } from '@/components/shared/ListControls'
import { Button } from '@/components/ui/button'
import { useCohortCounts } from '@/lib/admin/cohorts'
import { useAllCohorts, usePrograms } from '@/lib/admin/overview'
import { Icons } from '@/lib/icons'
import { useUrlState } from '@/lib/use-url-state'
import { cn } from '@/lib/utils'

const PAGE = 20
const STATUSES = [['', 'All'], ['OPEN', 'Open'], ['UPCOMING', 'Upcoming'], ['CLOSED', 'Closed']] as const

function CohortsPage() {
  const url = useUrlState()
  const programId = url.get('programme')
  const status = url.get('status')
  const page = Number(url.get('page', '1')) || 1
  const creating = url.get('create') === '1'

  const programs = usePrograms()
  const cohorts = useAllCohorts(programs.data)
  const inProgramme = cohorts.data.filter((c) => !programId || String(c.program_id) === programId)
  const count = (s: string) => inProgramme.filter((c) => !s || c.status.toUpperCase() === s).length
  // Newest first: upcoming and running cohorts before closed ones.
  const rows = inProgramme
    .filter((c) => !status || c.status.toUpperCase() === status)
    .sort((a, b) => b.start_date.localeCompare(a.start_date))
  const shown = rows.slice((page - 1) * PAGE, page * PAGE)
  const counts = useCohortCounts(shown)
  const loading = programs.isPending || cohorts.isPending

  return (
    <div className="grid gap-5 px-8 pt-8 pb-12 text-ink">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="type-page-title">Cohorts</h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Every dated run of a programme.{!loading && ` ${count('OPEN')} open, ${count('UPCOMING')} upcoming.`}
          </p>
        </div>
        <Button variant="primary" onClick={() => url.set({ create: 1 })}><Icons.add size={16} aria-hidden />New cohort</Button>
      </header>

      <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
        <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle px-4 py-3">
          <FilterSelect id="ch-programme" label="Programme" allLabel="All programmes" value={programId}
            onChange={(v) => url.set({ programme: v, page: null })}
            options={(programs.data ?? []).map((p) => ({ value: String(p.id), label: p.title }))} />
          <div role="group" aria-label="Status" className="flex rounded-md bg-sunken p-0.5">
            {STATUSES.map(([v, l]) => (
              <button key={v} type="button" aria-pressed={status === v} onClick={() => url.set({ status: v, page: null })}
                className={cn('h-7 rounded-[6px] px-2.5 text-[13px] font-medium text-ink-secondary', status === v && 'bg-surface text-ink shadow-raised')}>
                {l} <span className="tabular-nums text-ink-tertiary">{loading ? '' : count(v)}</span>
              </button>
            ))}
          </div>
        </div>
        <CohortsTable rows={shown} programs={programs.data ?? []} counts={counts} loading={loading}
          error={programs.isError || cohorts.isError} onRetry={() => { programs.refetch(); cohorts.refetch() }}
          filtered={Boolean(programId || status)} />
        <Pager page={page} size={PAGE} total={rows.length} onPage={(p) => url.set({ page: p > 1 ? p : null })} />
      </section>

      <NewCohortSheet open={creating} onClose={() => url.set({ create: null })} programs={programs.data ?? []} defaultProgramId={programId} />
    </div>
  )
}

export default function Page() {
  return <Suspense><CohortsPage /></Suspense>
}
