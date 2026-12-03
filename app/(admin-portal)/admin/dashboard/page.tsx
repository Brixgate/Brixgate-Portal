'use client'

import Link from 'next/link'
import { Plus } from '@phosphor-icons/react'
import { ApplicationsWaiting } from '@/components/admin/overview/ApplicationsWaiting'
import { EnrolmentTrend } from '@/components/admin/overview/EnrolmentTrend'
import { OpenCohorts } from '@/components/admin/overview/OpenCohorts'
import { RecentPayments } from '@/components/admin/overview/RecentPayments'
import { SUMMARY_ICONS, SummaryCards, type SummaryItem } from '@/components/admin/overview/SummaryCards'
import { Button } from '@/components/ui/button'
import {
  isOpenCohort,
  sumByCurrency,
  useAllCohorts,
  useEnrolmentCount,
  usePaymentOverviews,
  usePrograms,
  useWaitingApplications,
} from '@/lib/admin/overview'
import { useAuth } from '@/lib/auth-context'
import { dateWAT, hourWAT, moneyMix } from '@/lib/format'

function greeting(): string {
  const h = hourWAT()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function OverviewPage() {
  const { user } = useAuth()
  const programs = usePrograms()
  const cohorts = useAllCohorts(programs.data)
  const open = cohorts.data.filter(isOpenCohort)
  const money = usePaymentOverviews(open)
  const enrolments = useEnrolmentCount()
  const applications = useWaitingApplications()

  const students = Array.from(money.byCohort.values()).flatMap((o) => o.students)
  const moneyLoading = programs.isPending || cohorts.isPending || money.isPending
  const moneyError = programs.isError || cohorts.isError || money.isError
  const appsTotal = (applications.data?.expertTotal ?? 0) + (applications.data?.teamTotal ?? 0)

  const summary: SummaryItem[] = [
    {
      label: 'Collected, open cohorts', icon: SUMMARY_ICONS.collected, tone: 2, href: '/admin/payments',
      value: moneyMix(sumByCurrency(students, 'amount_paid')),
      detail: `paid so far by students in ${open.length} open cohort${open.length === 1 ? '' : 's'}`,
      loading: moneyLoading, error: moneyError,
    },
    {
      label: 'Still to collect', icon: SUMMARY_ICONS.outstanding, tone: 'neutral', href: '/admin/payments',
      value: moneyMix(sumByCurrency(students, 'outstanding_amount')),
      detail: `${students.filter((s) => s.outstanding_amount > 0).length} students with a balance`,
      loading: moneyLoading, error: moneyError,
    },
    {
      label: 'Enrolments', icon: SUMMARY_ICONS.enrolments, tone: 1, href: '/admin/enrollments',
      value: (enrolments.data ?? 0).toLocaleString('en-NG'), detail: 'across all cohorts',
      loading: enrolments.isPending, error: enrolments.isError,
    },
    {
      label: 'Applications waiting', icon: SUMMARY_ICONS.applications, tone: 3, href: '/admin/expert-applications',
      value: appsTotal.toLocaleString('en-NG'),
      detail: `${applications.data?.expertTotal ?? 0} experts · ${applications.data?.teamTotal ?? 0} teams`,
      loading: applications.isPending, error: applications.isError,
    },
  ]

  return (
    <div className="grid gap-6 px-8 pt-8 pb-12 text-ink">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="type-page-title">{greeting()}{user?.firstName ? `, ${user.firstName}` : ''}</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {dateWAT(new Date().toISOString())}{!moneyLoading && ` · ${open.length} open cohort${open.length === 1 ? '' : 's'}`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="secondary"><Link href="/admin/programs?create=1">New programme</Link></Button>
          <Button asChild variant="primary"><Link href="/admin/cohorts?create=1"><Plus size={16} aria-hidden />New cohort</Link></Button>
        </div>
      </header>

      <SummaryCards items={summary} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <EnrolmentTrend programs={programs.data ?? []} cohorts={cohorts.data} />
        <RecentPayments />
      </div>

      <OpenCohorts
        cohorts={open}
        programs={programs.data ?? []}
        overviews={money.byCohort}
        loading={programs.isPending || cohorts.isPending}
        error={programs.isError || cohorts.isError}
        onRetry={() => { programs.refetch(); cohorts.refetch() }}
      />

      <ApplicationsWaiting query={applications} />
    </div>
  )
}
