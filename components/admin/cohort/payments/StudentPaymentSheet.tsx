'use client'

import { useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { ConfirmDialog } from '@/components/ui/alert-dialog'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { getApiError } from '@/lib/api-client'
import {
  accessBadge, accountActive, payBadge, planLabel, useAccount, usePaymentPlan, usePlanId, useSetAccountStatus,
  type StudentPayment,
} from '@/lib/admin/cohort-payments'
import { dateTimeWAT, dateWAT, money } from '@/lib/format'
import { ExtendDeadlineDialog, ReduceBalanceDialog } from './BalanceDialogs'
import { PlanHistory } from './PlanHistory'
import { RecordPaymentDialog } from './RecordPaymentDialog'

type Open = 'record' | 'reduce' | 'extend' | 'account' | null

export function StudentPaymentSheet({ cohortId, cohortTitle, student, initial, onClose }: {
  cohortId: string
  cohortTitle: string
  student: StudentPayment | null
  initial?: Open
  onClose: () => void
}) {
  const planId = usePlanId(cohortId, student)
  const plan = usePaymentPlan(planId.data)
  const account = useAccount(student?.user_id)
  const setStatus = useSetAccountStatus(student?.user_id ?? 0)
  const [open, setOpen] = useState<Open>(initial ?? null)

  if (!student) return null
  const p = plan.data
  const currency = p?.currency ?? student.currency ?? 'NGN'
  const total = p?.total_amount ?? student.ought_to_pay ?? 0
  const paid = p?.amount_paid ?? student.amount_paid ?? 0
  const left = p?.outstanding_amount ?? student.outstanding_amount ?? 0
  const name = student.name || student.email || 'Student'
  const active = accountActive(account.data)
  const late = (p?.installments ?? []).find((i) => (i.status ?? '').toUpperCase() === 'OVERDUE')
  const nextOpen = late ?? (p?.installments ?? []).find((i) => (i.outstanding_amount ?? 0) > 0)
  const access = (p?.access_status ?? student.access_status ?? '').toUpperCase()
  const [payText, payTone] = payBadge(p ?? student)
  const [accessText, accessTone] = accessBadge(access)
  const loading = planId.isPending || (!!planId.data && plan.isPending)

  async function toggleAccount() {
    try {
      await setStatus.mutateAsync(active ? 0 : 1)
      toast.success(active ? `${name}’s account is suspended` : `${name}’s account is active again`)
      setOpen(null)
    } catch (err) {
      toast.error(active ? 'Couldn’t suspend the account' : 'Couldn’t reactivate the account', { description: getApiError(err) })
    }
  }

  return (
    <Sheet open onOpenChange={(v) => { if (!v) onClose() }}>
      <SheetContent label={`Payment for ${name}`}>
        <SheetHeader>
          <h2 className="font-display text-lg font-semibold text-ink">Student payment</h2>
          <p className="mt-1 text-[13px] text-ink-secondary">{cohortTitle}</p>
        </SheetHeader>
        <SheetBody className="gap-5">
          <div className="flex items-center gap-3">
            <PersonAvatar name={name} toneKey={student.email ?? name} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink">{name}</p>
              <p className="truncate text-[13px] text-ink-tertiary">{[student.email, account.data?.full_phone_number].filter(Boolean).join(' · ')}</p>
            </div>
            <Button asChild size="sm" variant="ghost"><Link href={`/admin/cohorts/${cohortId}/members/${student.user_id}`}>Open profile</Link></Button>
          </div>

          {late && (
            <Banner tone="danger">
              <p className="font-medium">Installment {late.installment_number} is overdue.</p>
              <p className="text-ink-secondary">{[late.due_date && `It was due ${dateWAT(late.due_date)}`, late.grace_due_date && `the grace period ends ${dateWAT(late.grace_due_date)}`].filter(Boolean).join(' and ')}.</p>
            </Banner>
          )}

          {loading ? (
            <div className="grid gap-3"><Skeleton className="h-10 w-48" /><Skeleton className="h-2 w-full" /><Skeleton className="h-28 w-full" /></div>
          ) : planId.isError || plan.isError ? (
            <Banner tone="danger">We couldn’t load this payment plan. <button type="button" className="font-medium underline" onClick={() => { planId.refetch(); plan.refetch() }}>Try again</button></Banner>
          ) : !planId.data ? (
            <Banner tone="info">This enrolment has no payment plan, so payments can’t be recorded or changed here.</Banner>
          ) : (
            <>
              <div className="grid gap-2">
                <p className="flex items-baseline gap-2"><span className="font-display text-[28px] font-semibold tabular-nums">{money(paid, currency)}</span><span className="text-[13px] text-ink-secondary">paid of {money(total, currency)}</span></p>
                <div className="h-1.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label="Paid so far" aria-valuemin={0} aria-valuemax={total} aria-valuenow={paid}>
                  <div className="h-full rounded-full bg-success" style={{ width: `${total ? Math.min(100, (paid / total) * 100) : 0}%` }} />
                </div>
              </div>
              {p && <PlanHistory plan={p} currency={currency} />}
            </>
          )}

          <dl className="grid grid-cols-[120px_1fr] gap-x-4 gap-y-2.5 text-[13px]">
            <dt className="text-ink-tertiary">Plan</dt><dd>{planLabel(p?.payment_mode ?? student.payment_mode, p?.number_of_installments)} · {currency}</dd>
            <dt className="text-ink-tertiary">Payment</dt><dd><StatusBadge tone={payTone}>{payText}</StatusBadge></dd>
            <dt className="text-ink-tertiary">Access</dt><dd>{access ? <StatusBadge tone={accessTone}>{accessText}</StatusBadge> : '—'}</dd>
            <dt className="text-ink-tertiary">Account</dt>
            <dd className="flex items-center gap-3">
              {account.isPending ? <Skeleton className="h-5 w-20" /> : <StatusBadge tone={active ? 'success' : 'danger'}>{active ? 'Active' : 'Suspended'}</StatusBadge>}
              {!account.isPending && <button type="button" className="text-[13px] font-medium text-ink-secondary underline hover:text-ink" onClick={() => setOpen('account')}>{active ? 'Suspend account' : 'Reactivate'}</button>}
            </dd>
            <dt className="text-ink-tertiary">Last sign-in</dt><dd>{account.data?.last_login_at ? dateTimeWAT(account.data.last_login_at) : '—'}</dd>
          </dl>
        </SheetBody>
        <SheetFooter>
          <Button type="button" disabled={!planId.data || left <= 0} onClick={() => setOpen('reduce')}>Reduce balance</Button>
          <Button type="button" disabled={!planId.data || left <= 0} onClick={() => setOpen('extend')}>Extend deadline</Button>
          <Button type="button" variant="primary" className="ml-auto" disabled={!planId.data} onClick={() => setOpen('record')}>Record payment</Button>
        </SheetFooter>
      </SheetContent>

      <RecordPaymentDialog cohortId={cohortId} cohortTitle={cohortTitle} student={student} planId={planId.data} currency={currency} left={left}
        open={open === 'record' && !!planId.data} onClose={() => setOpen(null)} />
      <ReduceBalanceDialog cohortId={cohortId} student={student} planId={planId.data} currency={currency} left={left}
        open={open === 'reduce'} onClose={() => setOpen(null)} />
      <ExtendDeadlineDialog cohortId={cohortId} student={student} planId={planId.data} installment={nextOpen} currency={currency}
        open={open === 'extend'} onClose={() => setOpen(null)} />
      <ConfirmDialog open={open === 'account'} onOpenChange={(v) => { if (!v) setOpen(null) }} busy={setStatus.isPending} onConfirm={toggleAccount}
        title={active ? `Suspend ${name}’s account?` : `Reactivate ${name}’s account?`}
        description={active ? 'This suspends their whole Brixgate account, not only this cohort.' : 'This makes their Brixgate account active again.'}
        confirmLabel={active ? 'Suspend account' : 'Reactivate account'} />
    </Sheet>
  )
}
