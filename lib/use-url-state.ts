'use client'

import { useCallback } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

type Changes = Record<string, string | number | null>

function build(pathname: string, current: string, changes: Changes): string {
  const next = new URLSearchParams(current)
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === '') next.delete(k)
    else next.set(k, String(v))
  }
  const qs = next.toString()
  return qs ? `${pathname}?${qs}` : pathname
}

/**
 * Tabs, filters, pages and open panels live in the URL, so they survive refresh and can be shared.
 * Updates use history.replaceState (Next 14.1+ keeps useSearchParams in sync), so they are instant
 * and don't refetch the page from the server.
 */
export function useUrlState() {
  const pathname = usePathname() ?? ''
  const params = useSearchParams()
  const current = params?.toString() ?? ''

  const get = useCallback((key: string, fallback = '') => params?.get(key) ?? fallback, [params])

  const set = useCallback(
    (changes: Changes) => window.history.replaceState(null, '', build(pathname, current, changes)),
    [pathname, current]
  )

  const href = useCallback((changes: Changes) => build(pathname, current, changes), [pathname, current])

  return { get, set, href }
}
