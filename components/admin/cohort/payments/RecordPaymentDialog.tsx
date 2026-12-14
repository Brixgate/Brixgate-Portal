'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { Button } from '@/components/ui/button'
import { FormDialog, MoneyInput } from '@/components/ui/dialog'
import { Field, fieldDescription } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { getApiError } from '@/lib/api-client'
import { useRecordPayment, type PayMethod, type StudentPayment } from '@/lib/admin/cohort-payments'
import { money } from '@/lib/format'

const METHODS: [PayMethod, string][] = [['BANK_TRANSFER', 'Bank transfer'], ['CASH', 'Cash'], ['POS', 'POS'], ['OTHER', 'Other']]
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })

export function RecordPaymentDialog({ cohortId, cohortTitle, student, planId, currency, left, open, onClose }: {
  cohortId: string
  cohortTitle: string
  student: StudentPayment
  planId: number | null | undefined
  currency: string
  left: number
  open: boolean
  onClose: () => void
}) {
  const record = useRecordPayment(cohortId, planId)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PayMethod>('BANK_TRANSFER')
  const [date, setDate] = useState(today)
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [errors, setErrors] = useState<{ amount?: string; note?: string; date?: string }>({})

  const value = Number(amount)
  const name = student.name || student.email || 'this student'

  function close() {
    setAmount(''); setMethod('BANK_TRANSFER'); setDate(today()); setReference(''); setNote(''); setConfirmed(false); setErrors({})
    onClose()
  }

  async function submit() {
    const e: typeof errors = {}
    if (!(value > 0)) e.amount = 'Enter the amount received.'
    if (!note.trim()) e.note = 'Add a note. It’s saved with the payment.'
    if (!date) e.date = 'Enter the date the money was received.'
    setErrors(e)
    if (e.amount || e.note || e.date || !planId) return
    try {
      const r = await record.mutateAsync({ amount: value, currency, method, note: note.trim(), reference: reference.trim(), collectedAt: date })
      toast.success(`${money(value, currency)} recorded for ${name}`, { description: r.activated ? 'Their access is now active.' : undefined })
      close()
    } catch (err) {
      toast.error('Couldn’t record this payment', { description: getApiError(err) })
    }
  }

  return (
    <FormDialog open={open} onOpenChange={(v) => { if (!v) close() }} title="Record manual payment"
      description="For money received outside Paystack or Stripe. It’s added to the student’s payment plan straight away."
      footer={<>
        <Button type="button" onClick={close}>Cancel</Button>
        <Button type="button" variant="primary" disabled={!confirmed || !planId} loading={record.isPending} onClick={submit}>
          {record.isPending ? 'Recording…' : value > 0 ? `Record ${money(value, currency)}` : 'Record payment'}
        </Button>
      </>}>
      <div className="flex items-center gap-3 rounded-md bg-surface-subtle px-3 py-2.5">
        <PersonAvatar name={name} toneKey={student.email ?? name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="truncate text-xs text-ink-tertiary">{cohortTitle} · {currency}</p>
        </div>
        <p className="text-right text-sm tabular-nums"><span className="font-medium">{money(left, currency)}</span><span className="block text-xs text-ink-tertiary">left to pay</span></p>
      </div>
      {!planId && <p role="alert" className="text-[13px] text-danger-text">This student has no payment plan in this cohort, so a payment can’t be recorded here.</p>}
      <Field id="rp-amount" label={`Amount (${currency})`} error={errors.amount}
        hint={value > left && left > 0 ? `That’s more than the ${money(left, currency)} left to pay. Check it before you record it.` : undefined}>
        <MoneyInput id="rp-amount" currency={currency} value={amount} onChange={setAmount} invalid={!!errors.amount}
          describedBy={fieldDescription('rp-amount', { error: errors.amount, hint: value > left })} />
      </Field>
      <Field id="rp-method" label="Payment method">
        <select id="rp-method" value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}
          className="h-9 w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-ink">
          {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="rp-date" label="Date received" error={errors.date}>
          <Input id="rp-date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)}
            aria-invalid={!!errors.date || undefined} aria-describedby={fieldDescription('rp-date', { error: errors.date })} />
        </Field>
        <Field id="rp-ref" label={<>Reference <span className="font-normal text-ink-tertiary">(optional)</span></>}>
          <Input id="rp-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Receipt or transfer ref" />
        </Field>
      </div>
      <Field id="rp-note" label="Note" error={errors.note}>
        <textarea id="rp-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={!!errors.note || undefined}
          aria-describedby={fieldDescription('rp-note', { error: errors.note })}
          className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-ink aria-invalid:border-danger" placeholder="e.g. Second installment, paid by transfer" />
      </Field>
      <label className="flex items-start gap-2.5 text-[13px] text-ink-secondary">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 size-4 accent-ink" />
        I confirm this payment was received from the student and the amount is correct.
      </label>
    </FormDialog>
  )
}
