'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Pager, TableLoading, TableMessage } from '@/components/shared/ListControls'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isFacilitator, planLabel, progressBadge, roleLabel, statusBadge, useCohortPeople, type PersonRow } from '@/lib/admin/cohort-people'
import { dateWAT } from '@/lib/format'
import { Icons } from '@/lib/icons'
import { useUrlState } from '@/lib/use-url-state'
import { cn } from '@/lib/utils'
import { AddFacilitatorSheet } from './AddFacilitatorSheet'

const PAGE = 20
const COLS = 7
const FILTERS = [['', 'All'], ['students', 'Students'], ['staff', 'Instructors']] as const

function seats(r: PersonRow): string {
  if (r.seatsPurchased == null) return '—'
  if (r.seatsPurchased <= 1 && r.plan === 'INDIVIDUAL') return '1'
  return r.seatsUsed != null ? `${r.seatsUsed} / ${r.seatsPurchased}` : String(r.seatsPurchased)
}

export function CohortPeople({ cohortId }: { cohortId: string }) {
  const url = useUrlState()
  const who = url.get('who')
  const page = Number(url.get('page', '1')) || 1
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const query = useCohortPeople(cohortId)
  const all = query.data?.rows ?? []
  const count = (w: string) => all.filter((r) => (w === 'staff' ? isFacilitator(r) : w === 'students' ? !isFacilitator(r) : true)).length
  const q = search.trim().toLowerCase()
  const rows = all
    .filter((r) => (who === 'staff' ? isFacilitator(r) : who === 'students' ? !isFacilitator(r) : true))
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q))
  const shown = rows.slice((page - 1) * PAGE, page * PAGE)

  return (
    <div className="grid content-start gap-4 px-8 py-6">
      <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
        <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle px-4 py-3">
          <label htmlFor="pp-search" className="sr-only">Search people</label>
          <Input id="pp-search" className="h-8 max-w-[280px] text-[13px]" placeholder="Search name or email" value={search}
            onChange={(e) => { setSearch(e.target.value); if (page > 1) url.set({ page: null }) }} />
          <div role="group" aria-label="Show" className="flex rounded-md bg-sunken p-0.5">
            {FILTERS.map(([v, l]) => (
              <button key={v} type="button" aria-pressed={who === v} onClick={() => url.set({ who: v, page: null })}
                className={cn('h-7 rounded-[6px] px-2.5 text-[13px] font-medium text-ink-secondary', who === v && 'bg-surface text-ink shadow-raised')}>
                {l} <span className="tabular-nums text-ink-tertiary">{query.isPending ? '' : count(v)}</span>
              </button>
            ))}
          </div>
          <Button size="sm" className="ml-auto" onClick={() => setAdding(true)}><Icons.instructors size={16} aria-hidden />Add instructor or admin</Button>
        </div>
        {(query.data?.partial || query.data?.truncated) && (
          <p role="status" className="border-b border-border-subtle bg-warning-tint px-4 py-2 text-[13px] text-ink">
            {query.data.partial ? 'Some people couldn’t be loaded, so this list may be incomplete. ' : ''}
            {query.data.truncated ? 'Only the first 100 enrolments are shown. ' : ''}
            <button type="button" className="font-medium underline" onClick={() => query.refetch()}>Reload</button>
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-[13px]">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs text-ink-tertiary">
              <tr>{['Name', 'Role', 'Plan', 'Seats', 'Status', 'Progress', 'Joined'].map((h) => <th key={h} className={cn('px-4 py-2.5 font-medium', h === 'Seats' && 'text-right')}>{h}</th>)}</tr>
            </thead>
            {query.isPending ? <TableLoading cols={COLS} /> : query.isError ? (
              <TableMessage cols={COLS} onRetry={() => query.refetch()}>We couldn’t load the people in this cohort.</TableMessage>
            ) : !shown.length ? (
              <TableMessage cols={COLS}>{q || who ? 'No one matches.' : 'No one has joined this cohort yet. Add students with “Add student”.'}</TableMessage>
            ) : (
              <tbody>{shown.map((r) => <PersonRowView key={r.key} r={r} cohortId={cohortId} />)}</tbody>
            )}
          </table>
        </div>
        <Pager page={page} size={PAGE} total={rows.length} onPage={(p) => url.set({ page: p > 1 ? p : null })} />
      </section>
      <AddFacilitatorSheet cohortId={cohortId} open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}

function PersonRowView({ r, cohortId }: { r: PersonRow; cohortId: string }) {
  const [statusText, statusTone] = statusBadge(r.status)
  const progress = progressBadge(r.progress)
  return (
    <tr className="relative h-12 border-b border-border-subtle last:border-b-0 hover:bg-surface-subtle">
      <td className="px-4 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <PersonAvatar name={r.name} toneKey={r.email} size="sm" />
          <span className="min-w-0">
            {r.userId ? (
              <Link href={`/admin/cohorts/${cohortId}/members/${r.userId}`} className="block truncate font-medium text-ink after:absolute after:inset-0">{r.name}</Link>
            ) : <span className="block truncate font-medium text-ink">{r.name}</span>}
            <span className="block truncate text-xs text-ink-tertiary">{r.email}</span>
          </span>
        </div>
      </td>
      <td className="px-4 py-2"><StatusBadge tone="neutral" className="[&>span:first-child]:hidden">{roleLabel(r.role)}</StatusBadge></td>
      <td className="px-4 py-2 text-ink-secondary">{planLabel(r.plan)}</td>
      <td className="px-4 py-2 text-right tabular-nums">{seats(r)}</td>
      <td className="px-4 py-2"><StatusBadge tone={statusTone}>{statusText}</StatusBadge></td>
      <td className="px-4 py-2">{progress ? <StatusBadge tone={progress[1]}>{progress[0]}</StatusBadge> : <span className="text-ink-tertiary">—</span>}</td>
      <td className="px-4 py-2 whitespace-nowrap text-ink-secondary">{r.joinedAt ? dateWAT(r.joinedAt) : '—'}</td>
    </tr>
  )
}
