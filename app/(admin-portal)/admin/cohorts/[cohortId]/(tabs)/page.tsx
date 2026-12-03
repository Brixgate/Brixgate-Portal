'use client'

import { useEffect } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'

// The cohort opens on Curriculum, as before, until the Overview tab is built.
export default function CohortIndex() {
  const router = useRouter()
  const params = useParams()
  const search = useSearchParams()
  useEffect(() => {
    const qs = search?.toString() ? `?${search.toString()}` : ''
    router.replace(`/admin/cohorts/${params.cohortId}/curriculum${qs}`)
  }, [router, params.cohortId, search])
  return null
}
