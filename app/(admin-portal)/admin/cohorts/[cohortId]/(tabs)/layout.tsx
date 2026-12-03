'use client'

import { Suspense } from 'react'
import { CohortProvider } from '@/components/admin/cohort/CohortContext'
import { CohortHeader } from '@/components/admin/cohort/CohortHeader'

// Shared header and tabs for every cohort section. Each tab is its own route.
export default function CohortTabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <CohortProvider>
        {/* As before: a fixed-height page; the header stays put and only the tab content scrolls. */}
        <div className="flex h-[calc(100vh-3.5rem)] flex-col overflow-hidden">
          <CohortHeader />
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-surface">{children}</div>
        </div>
      </CohortProvider>
    </Suspense>
  )
}
