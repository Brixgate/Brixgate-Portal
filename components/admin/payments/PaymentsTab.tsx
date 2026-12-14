'use client'

import { FilterSelect, SearchField, Pager, RowLink, TableLoading, TableMessage } from '@/components/shared/ListControls'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { StatusBadge } from '@/components/shared/StatusBadge'
import {
  PAGE_SIZE, PAYMENT_STATUSES, PAYMENT_TYPES, methodLabel, paymentAmount, paymentCurrency, paymentStatus, typeLabel,
  usePaymentsList, type Payment,
} from '@/lib/admin/payments'
import { dateWAT, money } from '@/lib/format'
import { useUrlState } from '@/lib/use-url-state'
import { cn } from '@/lib/utils'
import { PaymentSheet } from './PaymentSheet'

const COLS = 6

export function PaymentsTab() {
  const url = useUrlState()
  const page = Number(url.get('page', '1')) || 1
  const type = url.get('type')
  const status = url.get('status')
  const q = url.get('q')
  const openId = Number(url.get('payment')) || null
  const query = usePaymentsList(page, type, status, q)
  const rows = query.data?.rows ?? []
  const open = rows.find((r) => r.id === openId) ?? null
  const filtered = Boolean(type || status || q)

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle px-4 py-3">
        <SearchField id="pay-search" label="Search by name, email or reference" value={q} placeholder="Name, email or reference"
          onSearch={(v) => url.set({ q: v || null, page: null })} />
        <FilterSelect id="pay-type" label="Payment type" allLabel="All types" value={type}
          onChange={(v) => url.set({ type: v, page: null })} options={PAYMENT_TYPES.map((t) => ({ value: t, label: typeLabel(t) }))} />
        <FilterSelect id="pay-status" label="Status" allLabel="Any status" value={status}
          onChange={(v) => url.set({ status: v, page: null })} options={PAYMENT_STATUSES.map((s) => ({ value: s, label: paymentStatus(s)[0] }))} />
        {filtered && (
          <button type="button" onClick={() => url.set({ type: null, status: null, q: null, page: null })} className="ml-auto h-8 rounded-md px-2.5 text-[13px] font-medium text-ink-secondary hover:bg-sunken hover:text-ink">
            Clear filters
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className={cn('w-full min-w-[880px] text-left text-[13px]', query.isFetching && !query.isPending && 'opacity-60 transition-opacity')}>
          <thead className="border-b border-border-subtle bg-surface-subtle text-xs text-ink-tertiary">
            <tr>
              <th className="px-4 py-2.5 font-medium">Student</th>
              <th className="px-4 py-2.5 font-medium">Reference</th>
              <th className="px-4 py-2.5 text-right font-medium">Amount</th>
              <th className="px-4 py-2.5 font-medium">Paid with</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Date</th>
            </tr>
          </thead>
          {query.isPending ? <TableLoading cols={COLS} /> : query.isError ? (
            <TableMessage cols={COLS} onRetry={() => query.refetch()}>We couldn’t load payments.</TableMessage>
          ) : !rows.length ? (
            <TableMessage cols={COLS}>{q ? `No payments match “${q}”.` : filtered ? 'No payments match these filters.' : 'No payments yet. They show here as soon as a student pays.'}</TableMessage>
          ) : (
            <tbody>
              {rows.map((p) => <PaymentRow key={p.id} p={p} href={url.href({ payment: p.id })} />)}
            </tbody>
          )}
        </table>
      </div>
      <Pager page={page} size={PAGE_SIZE} total={query.data?.pagination?.total_elements ?? 0} busy={query.isFetching}
        onPage={(p) => url.set({ page: p > 1 ? p : null })} />
      <PaymentSheet payment={open} onClose={() => url.set({ payment: null })} />
    </section>
  )
}

function PaymentRow({ p, href }: { p: Payment; href: string }) {
  const name = p.user?.name || p.user?.email || 'Unknown payer'
  const { amount, of } = paymentAmount(p)
  const currency = paymentCurrency(p)
  const [label, tone] = paymentStatus(p.payment_status)
  return (
    <tr className="relative h-12 border-b border-border-subtle last:border-b-0 hover:bg-surface-subtle">
      <td className="px-4 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <PersonAvatar name={name} toneKey={p.user?.email ?? undefined} size="sm" />
          <span className="min-w-0">
            {/* The name is the row's link; it covers the whole row. */}
            <RowLink href={href} className="block truncate font-medium text-ink after:absolute after:inset-0">{name}</RowLink>
            <span className="block truncate text-xs text-ink-tertiary">{p.user?.email}</span>
          </span>
        </div>
      </td>
      <td className="px-4 py-2 font-mono text-xs whitespace-nowrap text-ink-secondary">{p.brixgate_reference || p.payment_reference || '—'}</td>
      <td className="px-4 py-2 text-right tabular-nums">
        <span className="font-medium text-ink">{money(amount, currency)}</span>
        {of && <span className="block text-xs text-ink-tertiary">of {money(of, currency)}</span>}
      </td>
      <td className="px-4 py-2 text-ink-secondary">{methodLabel(p.payment_method)}</td>
      <td className="px-4 py-2"><StatusBadge tone={tone}>{label}</StatusBadge></td>
      <td className="px-4 py-2 whitespace-nowrap text-ink-secondary">{dateWAT(p.payment_date ?? p.created_at)}</td>
    </tr>
  )
}
