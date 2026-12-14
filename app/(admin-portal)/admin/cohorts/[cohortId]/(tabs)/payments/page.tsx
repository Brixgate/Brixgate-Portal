'use client'
import { useCohort } from '@/components/admin/cohort/CohortContext'
import { CohortPayments } from '@/components/admin/cohort/payments/CohortPayments'

export default function Page() {
  const { cohortId, programId, cohort } = useCohort()
  return <CohortPayments cohortId={cohortId} programId={programId} cohortTitle={cohort?.title ?? 'This cohort'} />
}
