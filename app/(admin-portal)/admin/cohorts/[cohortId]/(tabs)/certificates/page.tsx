'use client'

import { useCohort } from '@/components/admin/cohort/CohortContext'
import { CertificatesTab } from '@/components/admin/cohort/legacy/CertificatesTab'

export default function Page() {
  const { cohortId, programId } = useCohort()
  return <CertificatesTab cohortId={cohortId} programId={programId} />
}
