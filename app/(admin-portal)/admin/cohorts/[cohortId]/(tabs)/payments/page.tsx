'use client'

import { useCohort } from '@/components/admin/cohort/CohortContext'
import { PaymentsTab } from '@/components/admin/cohort/legacy/PaymentsTab'

export default function Page() {
  const { cohortId, programId } = useCohort()
  return <PaymentsTab cohortId={cohortId} programId={programId} />
}
