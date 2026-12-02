'use client'

import { useState } from 'react'
import { ArrowClockwise } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader } from '@/components/ui/sheet'
import { getApiError } from '@/lib/api-client'
import { methodLabel, paymentAmount, paymentCurrency, paymentStatus, requery, typeLabel, type Payment } from '@/lib/admin/payments'
import { dateTimeWAT, money } from '@/lib/format'
import { CopyValue, DetailRow, DetailSection } from './DetailList'

export function PaymentSheet({ payment, onClose }: { payment: Payment | null; onClose: () => void }) {
  return (
    <Sheet open={Boolean(payment)} onOpenChange={(v) => { if (!v) onClose() }}>
      {payment && (
        <SheetContent label={`Payment ${payment.brixgate_reference ?? payment.id}`}>
          <PaymentDetail key={payment.id} p={payment} />
        </SheetContent>
      )}
    </Sheet>
  )
}

function PaymentDetail({ p }: { p: Payment }) {
  const queryClient = useQueryClient()
  const [checking, setChecking] = useState(false)
  const [status, setStatus] = useState(p.payment_status)
  const [label, tone] = paymentStatus(status)
  const { amount, of } = paymentAmount(p)
  const currency = paymentCurrency(p)
  const name = p.user?.name || p.user?.email || 'Unknown payer'
  const gateway = methodLabel(p.payment_method)

  // Same rule as before: only pending payments can be re-checked, using the payment reference.
  async function check() {
    if (!p.payment_reference) return
    setChecking(true)
    try {
      const next = await requery(p.payment_reference)
      if (next && next !== status) {
        setStatus(next)
        toast.success(`Payment is now ${paymentStatus(next)[0].toLowerCase()}`)
        queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] })
      } else {
        toast('Still pending', { description: `${gateway} hasn’t confirmed it yet. Try again in a few minutes.` })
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
        <p className="type-metric text-ink">{money(amount, currency)}</p>
        {of && <p className="text-[13px] text-ink-tertiary">of {money(of, currency)}</p>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          <StatusBadge tone={tone}>{label}</StatusBadge>
          <StatusBadge tone="neutral">{gateway}</StatusBadge>
          <StatusBadge tone="neutral">{typeLabel(p.payment_type)}</StatusBadge>
        </div>
      </SheetHeader>
      <SheetBody>
        <div className="flex items-center gap-3">
          <PersonAvatar name={name} toneKey={p.user?.email ?? undefined} size="lg" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-ink">{name}</span>
            <span className="block truncate text-xs text-ink-tertiary">{p.user?.email ?? 'No email on file'}</span>
          </span>
        </div>
        <DetailSection title="Payment">
          <DetailRow label="Date">{dateTimeWAT(p.payment_date ?? p.created_at)}</DetailRow>
          <DetailRow label="Currency">{currency}</DetailRow>
          <DetailRow label="Phone" muted={!p.user?.full_phone_number}>{p.user?.full_phone_number || 'No phone number on file'}</DetailRow>
        </DetailSection>
        <DetailSection title="References">
          <DetailRow label="Brixgate"><CopyValue value={p.brixgate_reference} label="Brixgate reference" /></DetailRow>
          <DetailRow label={gateway === '—' ? 'Payment' : gateway}><CopyValue value={p.payment_reference} label="payment reference" /></DetailRow>
          <DetailRow label="Transaction ID"><CopyValue value={p.transaction_id} label="transaction ID" /></DetailRow>
        </DetailSection>
      </SheetBody>
      {status === 'PENDING' && p.payment_reference && (
        <SheetFooter>
          <Button className="flex-1" onClick={check} loading={checking}>
            {!checking && <ArrowClockwise size={16} aria-hidden />}
            {checking ? 'Checking…' : `Check with ${gateway}`}
          </Button>
        </SheetFooter>
      )}
    </>
  )
}
