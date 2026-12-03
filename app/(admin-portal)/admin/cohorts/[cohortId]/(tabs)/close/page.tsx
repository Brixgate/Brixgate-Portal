'use client'

import { useCohort } from '@/components/admin/cohort/CohortContext'
import { ClosureTab } from '@/components/admin/cohort/legacy/ClosureTab'

export default function Page() {
  const { cohortId, cohort, setCohort } = useCohort()
  return (
    <ClosureTab cohortId={cohortId} cohortStatus={cohort?.status}
      onCohortClosed={() => setCohort((prev) => (prev ? { ...prev, status: 'CLOSED' } : prev))} />
  )
}
