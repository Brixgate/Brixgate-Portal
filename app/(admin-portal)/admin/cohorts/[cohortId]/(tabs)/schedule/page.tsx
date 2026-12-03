'use client'

import { useCohort } from '@/components/admin/cohort/CohortContext'
import { ScheduleTab } from '@/components/admin/cohort/legacy/ScheduleTab'

export default function Page() {
  const { cohortId } = useCohort()
  return <ScheduleTab cohortId={cohortId} />
}
