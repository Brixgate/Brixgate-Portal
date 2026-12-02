import Link from 'next/link'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { StatusBadge, type StatusTone } from '@/components/shared/StatusBadge'
import { SectionCard, SectionEmpty, SectionError, SectionLoading } from '@/components/shared/SectionCard'
import { useRecentPayments } from '@/lib/admin/overview'
import { dateWAT, money } from '@/lib/format'

// API payment_status → word shown. Unknown statuses show as they come, in sentence case.
const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  SUCCESS: { label: 'Paid', tone: 'success' },
  PENDING: { label: 'Pending', tone: 'warning' },
  FAILED: { label: 'Failed', tone: 'danger' },
}

function statusOf(s: string) {
  return STATUS[s] ?? { label: s.charAt(0) + s.slice(1).toLowerCase(), tone: 'neutral' as const }
}

export function RecentPayments() {
  const { data, isPending, isError, refetch } = useRecentPayments()

  return (
    <SectionCard
      title="Recent payments"
      description="The latest money in, as received"
      action={<Link href="/admin/payments" className="text-[13px] font-medium text-ink underline-offset-4 hover:underline">All payments</Link>}
    >
      {isPending ? <SectionLoading rows={4} /> : isError ? <SectionError what="recent payments" onRetry={() => refetch()} /> : !data.length ? (
        <SectionEmpty>No payments yet. They show here as soon as a student pays.</SectionEmpty>
      ) : (
        <ul>
          {data.map((p) => {
            const name = p.user?.name || p.user?.email || 'Unknown payer'
            const status = statusOf(p.payment_status)
            return (
              <li key={p.id} className="flex items-center gap-3 border-b border-border-subtle px-5 py-3 last:border-b-0">
                <PersonAvatar name={name} toneKey={p.user?.email} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{name}</span>
                  <span className="block text-xs text-ink-tertiary">{dateWAT(p.payment_date ?? p.created_at)}</span>
                </span>
                <span className="grid justify-items-end gap-1">
                  <span className="text-sm font-medium tabular-nums text-ink">{money(p.amount_paid || p.payable_amount || 0, p.currency_paid || p.payable_currency || 'NGN')}</span>
                  <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </SectionCard>
  )
}
