'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { CheckoutsTab } from '@/components/admin/payments/CheckoutsTab'
import { PaymentsTab } from '@/components/admin/payments/PaymentsTab'
import { useUrlState } from '@/lib/use-url-state'
import { cn } from '@/lib/utils'

const TABS = [
  { id: 'payments', label: 'Payments' },
  { id: 'checkouts', label: 'Checkouts started' },
] as const

function PaymentsPage() {
  const url = useUrlState()
  const tab = url.get('tab') === 'checkouts' ? 'checkouts' : 'payments'

  return (
    <div className="grid gap-5 px-8 pt-8 pb-12 text-ink">
      <header>
        <h1 className="type-page-title">Payments</h1>
        <p className="mt-1.5 text-sm text-ink-secondary">Every payment and checkout across programmes, in ₦ and $.</p>
      </header>

      <nav aria-label="Payment views" className="flex gap-6 border-b border-border">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === 'payments' ? '/admin/payments' : '/admin/payments?tab=checkouts'}
            aria-current={tab === t.id ? 'page' : undefined}
            className={cn(
              'relative pb-2.5 text-sm font-medium text-ink-tertiary hover:text-ink',
              tab === t.id && 'text-ink after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-t-sm after:bg-ink'
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === 'payments' ? <PaymentsTab /> : <CheckoutsTab />}
    </div>
  )
}

export default function Page() {
  // useSearchParams needs a Suspense boundary in the App Router.
  return (
    <Suspense>
      <PaymentsPage />
    </Suspense>
  )
}
