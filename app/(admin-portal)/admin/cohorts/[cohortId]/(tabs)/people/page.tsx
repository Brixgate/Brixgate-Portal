'use client'

import { useCohort } from '@/components/admin/cohort/CohortContext'
import { PeopleTab } from '@/components/admin/cohort/legacy/PeopleTab'

export default function Page() {
  const { cohortId } = useCohort()
  return <PeopleTab cohortId={cohortId} />
}
