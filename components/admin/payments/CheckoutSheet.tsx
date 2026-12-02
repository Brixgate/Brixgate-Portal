'use client'

import { useState } from 'react'
import { ArrowClockwise, ArrowSquareOut, Clock } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader } from '@/components/ui/sheet'
import { getApiError } from '@/lib/api-client'
import { checkoutAmount, checkoutStatus, methodLabel, requery, typeLabel, type Checkout } from '@/lib/admin/payments'
import { dateTimeWAT, money } from '@/lib/format'
import { CopyValue, DetailRow, DetailSection } from './DetailList'

export function CheckoutSheet({ checkout, onClose }: { checkout: Checkout | null; onClose: () => void }) {
  return (
    <Sheet open={Boolean(checkout)} onOpenChange={(v) => { if (!v) onClose() }}>
      {checkout && (
        <SheetContent label={`Checkout ${checkout.brixgate_reference ?? checkout.id}`}>
          <CheckoutDetail key={checkout.id} c={checkout} />
        </SheetContent>
      )}
    </Sheet>
  )
}

function CheckoutDetail({ c }: { c: Checkout }) {
  const queryClient = useQueryClient()
  const [checking, setChecking] = useState(false)
  const [status, setStatus] = useState(c.status)
  const [label, tone] = checkoutStatus(status)
  const currency = c.currency || 'NGN'
  const gateway = methodLabel(c.provider)
  const name = c.user?.name || c.user?.email || 'Unknown student'
  const awaiting = status === 'INITIALIZED'
  const extras: [string, number | null | undefined][] = [
    ['Discount', c.discount_amount], ['Coupon', c.coupon_value], ['Wallet applied', c.wallet_applied_amount],
  ]

  // Same rule as before: only checkouts awaiting payment are re-checked, by Brixgate reference.
  async function check() {
    if (!c.brixgate_reference) return
    setChecking(true)
    try {
      const next = await requery(c.brixgate_reference)
      if (next && next !== status) {
        setStatus(next)
        toast.success(`Checkout is now ${checkoutStatus(next)[0].toLowerCase()}`)
        queryClient.invalidateQueries({ queryKey: ['admin', 'payment-intents'] })
      } else {
        toast('No change yet', { description: `${gateway} hasn’t confirmed a payment. Try again in a few minutes.` })
      }
    } catch (err) {
      toast.error(`Couldn’t check with ${gateway}`, { description: getApiError(err) })
    } finally {
      setChecking(false)
    }
  }

  return (
    <>
      <SheetHeader>
        <CopyValue value={c.brixgate_reference} label="Brixgate reference" />
        <p className="type-metric mt-2 text-ink">{money(checkoutAmount(c), currency)}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <StatusBadge tone={tone}>{label}</StatusBadge>
          <StatusBadge tone="neutral">{gateway}</StatusBadge>
          {c.payment_mode && <StatusBadge tone="neutral">{typeLabel(c.payment_mode)}</StatusBadge>}
        </div>
      </SheetHeader>
      <SheetBody>
        {awaiting && c.expires_at && (
          <p className="flex items-start gap-2 rounded-md bg-warning-tint px-3 py-2.5 text-[13px] leading-[18px] text-ink">
            <Clock size={16} className="mt-px shrink-0 text-warning" aria-hidden />
            <span>Checkout link expires <b className="font-semibold">{dateTimeWAT(c.expires_at)}</b>. Not paid yet.</span>
          </p>
        )}
        <div className="flex items-center gap-3">
          <PersonAvatar name={name} toneKey={c.user?.email ?? undefined} size="lg" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-ink">{name}</span>
            <span className="block truncate text-xs text-ink-tertiary">{c.user?.email ?? 'No email on file'}</span>
          </span>
        </div>
        <DetailSection title="Checkout">
          <DetailRow label="Phone" muted={!c.user?.full_phone_number}>{c.user?.full_phone_number || 'No phone number on file'}</DetailRow>
          <DetailRow label="Programme">{c.program?.title ?? '—'}</DetailRow>
          <DetailRow label="Cohort">{c.cohort?.title ?? '—'}</DetailRow>
          {c.installment_role && <DetailRow label="Installment">{typeLabel(c.installment_role)}</DetailRow>}
          {extras.filter(([, v]) => (v ?? 0) > 0).map(([k, v]) => <DetailRow key={k} label={k}>{money(v as number, currency)}</DetailRow>)}
          <DetailRow label="Started">{dateTimeWAT(c.created_at)}</DetailRow>
          {c.updated_at && <DetailRow label="Last updated">{dateTimeWAT(c.updated_at)}</DetailRow>}
        </DetailSection>
        <DetailSection title="References">
          <DetailRow label={gateway === '—' ? 'Gateway' : gateway}><CopyValue value={c.provider_reference} label="gateway reference" /></DetailRow>
        </DetailSection>
      </SheetBody>
      {(awaiting || c.authorization_url) && (
        <SheetFooter>
          {awaiting && c.brixgate_reference && (
            <Button className="flex-1" onClick={check} loading={checking}>
              {!checking && <ArrowClockwise size={16} aria-hidden />}
              {checking ? 'Checking…' : `Check with ${gateway}`}
            </Button>
          )}
          {c.authorization_url && (
            <Button asChild variant="ghost">
              <a href={c.authorization_url} target="_blank" rel="noopener noreferrer"><ArrowSquareOut size={16} aria-hidden />Checkout link</a>
            </Button>
          )}
        </SheetFooter>
      )}
    </>
  )
}
