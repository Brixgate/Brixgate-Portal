'use client'

import { CohortPeople } from '@/components/admin/cohort/people/CohortPeople'
import { useCohort } from '@/components/admin/cohort/CohortContext'

export default function Page() {
  const { cohortId } = useCohort()
  return <CohortPeople cohortId={cohortId} />
}
