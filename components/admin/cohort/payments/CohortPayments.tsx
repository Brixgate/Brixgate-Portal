'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { EnrollStudentModal } from '@/components/admin/cohort/legacy/PaymentsTab'
import { FilterSelect, Pager, TableLoading, TableMessage } from '@/components/shared/ListControls'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { isOverdue, isPaid, outstanding, payBadge, planLabel, useCohortPayments, type StudentPayment } from '@/lib/admin/cohort-payments'
import { dateWAT, money } from '@/lib/format'
import { Icons } from '@/lib/icons'
import { useUrlState } from '@/lib/use-url-state'
import { cn } from '@/lib/utils'
import { downloadPaymentsCsv } from './csv'
import { PaymentSummary } from './PaymentSummary'
import { StudentPaymentSheet } from './StudentPaymentSheet'

const PAGE = 20
const COLS = 6
const FILTERS = [['', 'All'], ['overdue', 'Overdue'], ['owing', 'Still owing'], ['paid', 'Paid']] as const
const match = (f: string) => (s: StudentPayment) =>
  f === 'overdue' ? isOverdue(s) : f === 'owing' ? outstanding(s) > 0 && !isOverdue(s) : f === 'paid' ? isPaid(s) : true

export function CohortPayments({ cohortId, programId, cohortTitle }: { cohortId: string; programId: number | null; cohortTitle: string }) {
  const url = useUrlState()
  const qc = useQueryClient()
  const show = url.get('show')
  const plan = url.get('plan')
  const page = Number(url.get('page', '1')) || 1
  const [search, setSearch] = useState('')
  const [sheet, setSheet] = useState<{ s: StudentPayment; action?: 'record' } | null>(null)
  const query = useCohortPayments(cohortId)
  const all = query.data ?? []
  const q = search.trim().toLowerCase()
  const byPlan = all.filter((s) => !plan || (plan === 'full' ? (s.payment_mode ?? 'FULL') === 'FULL' : (s.payment_mode ?? 'FULL') !== 'FULL'))
  const rows = byPlan.filter(match(show)).filter((s) => !q || (s.name ?? '').toLowerCase().includes(q) || (s.email ?? '').toLowerCase().includes(q))
  const shown = rows.slice((page - 1) * PAGE, page * PAGE)
  const enrolling = url.get('enrol') === '1'

  return (
    <div className="grid content-start gap-6 px-8 py-6">
      <PaymentSummary rows={all} loading={query.isPending} />
      <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
        <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle px-4 py-3">
          <label htmlFor="cp-search" className="sr-only">Search students</label>
          <Input id="cp-search" className="h-8 max-w-[240px] text-[13px]" placeholder="Search name or email" value={search}
            onChange={(e) => { setSearch(e.target.value); if (page > 1) url.set({ page: null }) }} />
          <div role="group" aria-label="Show" className="flex rounded-md bg-sunken p-0.5">
            {FILTERS.map(([v, l]) => (
              <button key={v} type="button" aria-pressed={show === v} onClick={() => url.set({ show: v || null, page: null })}
                className={cn('h-7 rounded-[6px] px-2.5 text-[13px] font-medium text-ink-secondary', show === v && 'bg-surface text-ink shadow-raised')}>
                {l} <span className={cn('tabular-nums text-ink-tertiary', v === 'overdue' && byPlan.some(isOverdue) && 'text-danger-text')}>{query.isPending ? '' : byPlan.filter(match(v)).length}</span>
              </button>
            ))}
          </div>
          <FilterSelect id="cp-plan" label="Plan" value={plan} onChange={(v) => url.set({ plan: v || null, page: null })} allLabel="All plans"
            options={[{ value: 'full', label: 'Full payment' }, { value: 'installments', label: 'Installments' }]} />
          <Button size="sm" className="ml-auto" disabled={!rows.length} onClick={() => downloadPaymentsCsv(rows, cohortTitle)}>Export CSV</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13px]">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs text-ink-tertiary">
              <tr>{['Student', 'Plan', 'Paid so far', 'Next due', 'Status', ''].map((h, i) => (
                <th key={i} className={cn('px-4 py-2.5 font-medium', h === 'Paid so far' && 'text-right')}>{h || <span className="sr-only">Actions</span>}</th>
              ))}</tr>
            </thead>
            {query.isPending ? <TableLoading cols={COLS} /> : query.isError ? (
              <TableMessage cols={COLS} onRetry={() => query.refetch()}>We couldn’t load this cohort’s payments.</TableMessage>
            ) : !shown.length ? (
              <TableMessage cols={COLS}>{q || show || plan ? 'No students match.' : 'No one is enrolled in this cohort yet. Use “Add student” to enrol someone with a payment plan.'}</TableMessage>
            ) : (
              <tbody>{shown.map((s) => <Row key={s.cohort_enrollment_id ?? s.user_id} s={s} onOpen={(action) => setSheet({ s, action })} />)}</tbody>
            )}
          </table>
        </div>
        <Pager page={page} size={PAGE} total={rows.length} onPage={(p) => url.set({ page: p > 1 ? p : null })} />
      </section>

      {sheet && (
        <StudentPaymentSheet key={sheet.s.user_id} cohortId={cohortId} cohortTitle={cohortTitle} student={sheet.s} initial={sheet.action ?? null} onClose={() => setSheet(null)} />
      )}
      {enrolling && (
        <EnrollStudentModal cohortId={cohortId} programId={programId} onClose={() => url.set({ enrol: null })}
          onSuccess={() => qc.invalidateQueries({ queryKey: ['admin', 'cohorts', cohortId, 'payments'] })} />
      )}
    </div>
  )
}

function Row({ s, onOpen }: { s: StudentPayment; onOpen: (action?: 'record') => void }) {
  const [text, tone] = payBadge(s)
  const cur = s.currency ?? 'NGN'
  const name = s.name || s.email || 'Unknown'
  const due = outstanding(s) > 0 ? s.next_due_date : undefined
  return (
    <tr className="relative h-12 border-b border-border-subtle last:border-b-0 hover:bg-surface-subtle">
      <td className="px-4 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <PersonAvatar name={name} toneKey={s.email ?? name} size="sm" />
          <span className="min-w-0">
            <button type="button" onClick={() => onOpen()} className="block truncate text-left font-medium text-ink after:absolute after:inset-0">{name}</button>
            <span className="block truncate text-xs text-ink-tertiary">{s.email}</span>
          </span>
        </div>
      </td>
      <td className="px-4 py-2 text-ink-secondary">{planLabel(s.payment_mode)} · {cur}</td>
      <td className="px-4 py-2 text-right tabular-nums whitespace-nowrap">
        <span className="font-medium text-ink">{money(s.amount_paid ?? 0, cur)}</span>
        <span className="text-ink-tertiary"> of {money(s.ought_to_pay ?? 0, cur)}</span>
      </td>
      <td className={cn('px-4 py-2 whitespace-nowrap', isOverdue(s) ? 'text-danger-text' : 'text-ink-secondary')}>{due ? dateWAT(due) : '—'}</td>
      <td className="px-4 py-2"><StatusBadge tone={tone}>{text}</StatusBadge></td>
      <td className="relative z-10 px-2 py-2 text-right">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" aria-label={`Actions for ${name}`}><Icons.more size={18} aria-hidden /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onOpen()}>View payment plan</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpen('record')} disabled={isPaid(s)}>Record manual payment</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  )
}
