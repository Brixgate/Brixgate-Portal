'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CaretRight } from '@phosphor-icons/react'
import { AdminAccountMenu } from './AdminAccountMenu'
import { AdminNotifications } from './AdminNotifications'
import { breadcrumbFor } from './nav'

// Shown on every admin page, detail pages included (the old bar hid itself there).
export function AdminTopbar() {
  const pathname = usePathname() ?? ''
  const parent = breadcrumbFor(pathname)

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-4 border-b border-border bg-surface px-8">
      {parent && (
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-ink-tertiary">
          <Link href={parent.href} className="rounded-sm hover:text-ink">{parent.label}</Link>
          <CaretRight size={12} aria-hidden />
        </nav>
      )}
      <div className="ml-auto flex items-center gap-2">
        <AdminNotifications />
        <AdminAccountMenu />
      </div>
    </header>
  )
}
