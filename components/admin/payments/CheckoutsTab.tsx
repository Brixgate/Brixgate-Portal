'use client'

import { FilterSelect, SearchField, Pager, RowLink, TableLoading, TableMessage } from '@/components/shared/ListControls'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { usePrograms, useProgramCohorts } from '@/lib/admin/overview'
import { CHECKOUT_STATUSES, PAGE_SIZE, checkoutAmount, checkoutStatus, methodLabel, useCheckoutsList, type Checkout } from '@/lib/admin/payments'
import { dateWAT, money } from '@/lib/format'
import { useUrlState } from '@/lib/use-url-state'
import { cn } from '@/lib/utils'
import { CheckoutSheet } from './CheckoutSheet'

const COLS = 6

export function CheckoutsTab() {
  const url = useUrlState()
  const page = Number(url.get('page', '1')) || 1
  const programId = url.get('programme')
  const cohortId = url.get('cohort')
  const status = url.get('status')
  const q = url.get('q')
  const openId = Number(url.get('checkout')) || null
  const programs = usePrograms()
  const cohorts = useProgramCohorts(programId)
  const query = useCheckoutsList(page, programId, cohortId, status, q)
  const rows = query.data?.rows ?? []
  const open = rows.find((r) => r.id === openId) ?? null
  const filtered = Boolean(programId || cohortId || status || q)
  const programCohorts = cohorts.data ?? []

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle px-4 py-3">
        <SearchField id="co-search" label="Search by name, email or reference" value={q} placeholder="Name, email or reference"
          onSearch={(v) => url.set({ q: v || null, page: null })} />
        <FilterSelect id="co-programme" label="Programme" allLabel="All programmes" value={programId}
          onChange={(v) => url.set({ programme: v, cohort: null, page: null })}
          options={(programs.data ?? []).map((p) => ({ value: String(p.id), label: p.title }))} />
        {programId && (
          <FilterSelect id="co-cohort" label="Cohort" allLabel="All cohorts" value={cohortId}
            onChange={(v) => url.set({ cohort: v, page: null })}
            options={programCohorts.map((c) => ({ value: String(c.id), label: c.title }))} />
        )}
        <FilterSelect id="co-status" label="Status" allLabel="Any status" value={status}
          onChange={(v) => url.set({ status: v, page: null })}
          options={CHECKOUT_STATUSES.map((s) => ({ value: s, label: checkoutStatus(s)[0] }))} />
        {filtered && (
          <button type="button" onClick={() => url.set({ programme: null, cohort: null, status: null, q: null, page: null })} className="ml-auto h-8 rounded-md px-2.5 text-[13px] font-medium text-ink-secondary hover:bg-sunken hover:text-ink">
            Clear filters
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className={cn('w-full min-w-[920px] text-left text-[13px]', query.isFetching && !query.isPending && 'opacity-60 transition-opacity')}>
          <thead className="border-b border-border-subtle bg-surface-subtle text-xs text-ink-tertiary">
            <tr>
              <th className="px-4 py-2.5 font-medium">Student</th>
              <th className="px-4 py-2.5 font-medium">Reference</th>
              <th className="px-4 py-2.5 font-medium">Programme · Cohort</th>
              <th className="px-4 py-2.5 text-right font-medium">Amount</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Started</th>
            </tr>
          </thead>
          {query.isPending ? <TableLoading cols={COLS} /> : query.isError ? (
            <TableMessage cols={COLS} onRetry={() => query.refetch()}>We couldn’t load checkouts.</TableMessage>
          ) : !rows.length ? (
            <TableMessage cols={COLS}>{q ? `No checkouts match “${q}”.` : filtered ? 'No checkouts match these filters.' : 'No checkouts started yet.'}</TableMessage>
          ) : (
            <tbody>{rows.map((c) => <CheckoutRow key={c.id} c={c} href={url.href({ checkout: c.id })} />)}</tbody>
          )}
        </table>
      </div>
      <Pager page={page} size={PAGE_SIZE} total={query.data?.pagination?.total_elements ?? 0} busy={query.isFetching}
        onPage={(p) => url.set({ page: p > 1 ? p : null })} />
      <CheckoutSheet checkout={open} onClose={() => url.set({ checkout: null })} />
    </section>
  )
}

function CheckoutRow({ c, href }: { c: Checkout; href: string }) {
  const name = c.user?.name || c.user?.email || 'Unknown student'
  const [label, tone] = checkoutStatus(c.status)
  const where = [c.program?.title, c.cohort?.title].filter(Boolean).join(' · ') || '—'
  return (
    <tr className="relative h-12 border-b border-border-subtle last:border-b-0 hover:bg-surface-subtle">
      <td className="px-4 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <PersonAvatar name={name} toneKey={c.user?.email ?? undefined} size="sm" />
          <span className="min-w-0">
            <RowLink href={href} className="block truncate font-medium text-ink after:absolute after:inset-0">{name}</RowLink>
            <span className="block truncate text-xs text-ink-tertiary">{c.user?.email}</span>
          </span>
        </div>
      </td>
      <td className="px-4 py-2 font-mono text-xs whitespace-nowrap text-ink-secondary">{c.brixgate_reference || '—'}</td>
      <td className="max-w-[260px] truncate px-4 py-2 text-ink-secondary" title={where}>{where}</td>
      <td className="px-4 py-2 text-right tabular-nums">
        <span className="font-medium text-ink">{money(checkoutAmount(c), c.currency || 'NGN')}</span>
        <span className="block text-xs text-ink-tertiary">{methodLabel(c.provider)}</span>
      </td>
      <td className="px-4 py-2"><StatusBadge tone={tone}>{label}</StatusBadge></td>
      <td className="px-4 py-2 whitespace-nowrap text-ink-secondary">{dateWAT(c.created_at)}</td>
    </tr>
  )
}
