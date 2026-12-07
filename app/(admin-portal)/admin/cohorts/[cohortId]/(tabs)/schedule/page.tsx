'use client'

import { useCohort } from '@/components/admin/cohort/CohortContext'
import { CohortSchedule } from '@/components/admin/cohort/schedule/CohortSchedule'

export default function Page() {
  const { cohortId } = useCohort()
  return <CohortSchedule cohortId={cohortId} />
}
