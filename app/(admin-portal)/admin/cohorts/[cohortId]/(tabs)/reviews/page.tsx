'use client'

import { useCohort } from '@/components/admin/cohort/CohortContext'
import { ReviewsTab } from '@/components/admin/cohort/legacy/ReviewsTab'

export default function Page() {
  const { cohortId, programId } = useCohort()
  return <ReviewsTab cohortId={cohortId} programId={programId} />
}
