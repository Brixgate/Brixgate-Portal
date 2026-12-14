'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FormDialog, MoneyInput } from '@/components/ui/dialog'
import { Field, fieldDescription } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { getApiError } from '@/lib/api-client'
import { useExtendDeadline, useReduceBalance, type AdjustType, type Installment, type StudentPayment } from '@/lib/admin/cohort-payments'
import { dateWAT, money } from '@/lib/format'

const TYPES: [AdjustType, string][] = [['SCHOLARSHIP', 'Scholarship'], ['DISCOUNT', 'Discount'], ['WAIVER', 'Waiver'], ['CORRECTION', 'Correction']]
const selectClass = 'h-9 w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-ink'

interface Common { cohortId: string; student: StudentPayment; planId: number | null | undefined; open: boolean; onClose: () => void }

export function ReduceBalanceDialog({ cohortId, student, planId, currency, left, open, onClose }: Common & { currency: string; left: number }) {
  const reduce = useReduceBalance(cohortId, planId)
  const [type, setType] = useState<AdjustType>('SCHOLARSHIP')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const value = Number(amount)
  const name = student.name || student.email || 'this student'

  function close() { setType('SCHOLARSHIP'); setAmount(''); setReason(''); setError(''); onClose() }

  async function submit() {
    if (!(value > 0)) return setError('Enter the amount to take off.')
    if (left > 0 && value > left) return setError(`It can’t be more than the ${money(left, currency)} left to pay.`)
    setError('')
    try {
      await reduce.mutateAsync({ type, amount: value, reason: reason.trim() })
      toast.success(`${name}’s balance reduced by ${money(value, currency)}`)
      close()
    } catch (err) {
      toast.error('Couldn’t reduce the balance', { description: getApiError(err) })
    }
  }

  return (
    <FormDialog open={open} onOpenChange={(v) => { if (!v) close() }} title="Reduce balance"
      description={`${name} · ${money(left, currency)} left to pay`}
      footer={<>
        <Button type="button" onClick={close}>Cancel</Button>
        <Button type="button" variant="primary" disabled={!planId} loading={reduce.isPending} onClick={submit}>
          {reduce.isPending ? 'Saving…' : value > 0 ? `Reduce by ${money(value, currency)}` : 'Reduce balance'}
        </Button>
      </>}>
      <Field id="rb-type" label="Type">
        <select id="rb-type" value={type} onChange={(e) => setType(e.target.value as AdjustType)} className={selectClass}>
          {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Field>
      <Field id="rb-amount" label="Amount to take off" error={error}
        hint={value > 0 && value <= left ? `New balance: ${money(left - value, currency)}` : undefined}>
        <MoneyInput id="rb-amount" currency={currency} value={amount} onChange={setAmount} invalid={!!error}
          describedBy={fieldDescription('rb-amount', { error, hint: value > 0 })} />
      </Field>
      <Field id="rb-reason" label={<>Reason <span className="font-normal text-ink-tertiary">(optional)</span></>}>
        <Input id="rb-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </FormDialog>
  )
}

const DAY = 24 * 60 * 60 * 1000
const isoDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })

export function ExtendDeadlineDialog({ cohortId, student, planId, installment, currency, open, onClose }: Common & { installment?: Installment; currency: string }) {
  const extend = useExtendDeadline(cohortId, student, planId)
  const [date, setDate] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const name = student.name || student.email || 'this student'
  const due = installment?.due_date ?? student.next_due_date

  function close() { setDate(''); setReason(''); setError(''); onClose() }

  async function submit() {
    if (!date) return setError('Pick the new deadline.')
    const today = new Date(`${isoDay(new Date())}T00:00:00`)
    const days = Math.ceil((new Date(`${date}T00:00:00`).getTime() - today.getTime()) / DAY)
    if (days <= 0) return setError('The new deadline must be after today.')
    setError('')
    try {
      await extend.mutateAsync({ additionalDays: days, reason: reason.trim() })
      toast.success(`${name} now has until ${dateWAT(`${date}T12:00:00Z`)} to pay`)
      close()
    } catch (err) {
      toast.error('Couldn’t extend the deadline', { description: getApiError(err) })
    }
  }

  const what = installment ? `installment ${installment.installment_number ?? ''}, ${money(installment.outstanding_amount ?? installment.amount_due ?? 0, currency)}` : 'next payment'
  return (
    <FormDialog open={open} onOpenChange={(v) => { if (!v) close() }} title="Extend payment deadline"
      description={`${name} · ${what}`}
      footer={<>
        <Button type="button" onClick={close}>Cancel</Button>
        <Button type="button" variant="primary" loading={extend.isPending} onClick={submit}>{extend.isPending ? 'Saving…' : 'Extend deadline'}</Button>
      </>}>
      <Field id="ed-date" label="New deadline" error={error} hint={due ? `Was due ${dateWAT(due)}.` : undefined}>
        <Input id="ed-date" type="date" min={isoDay(new Date(Date.now() + DAY))} value={date} onChange={(e) => setDate(e.target.value)}
          aria-invalid={!!error || undefined} aria-describedby={fieldDescription('ed-date', { error, hint: due })} />
      </Field>
      <Field id="ed-reason" label={<>Reason <span className="font-normal text-ink-tertiary">(optional)</span></>}>
        <Input id="ed-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </FormDialog>
  )
}
