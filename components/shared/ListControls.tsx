'use client'

import { ArrowClockwise } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useEffect, useState } from 'react'
import { Icons } from '@/lib/icons'

/** Search box that commits on Enter (or clearing), so each search is one request. */
export function SearchField({ id, label, value, onSearch, placeholder }: {
  id: string
  label: string
  value: string
  onSearch: (v: string) => void
  placeholder: string
}) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); onSearch(text.trim()) }} className="relative w-[280px] max-w-full">
      <label htmlFor={id} className="sr-only">{label}</label>
      <Icons.search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-tertiary" />
      <input id={id} type="search" value={text} placeholder={placeholder}
        onChange={(e) => { setText(e.target.value); if (!e.target.value && value) onSearch('') }}
        className="h-8 w-full rounded-md border border-border-strong bg-surface pr-3 pl-8 text-[13px] text-ink placeholder:text-ink-tertiary" />
    </form>
  )
}

/** Native select styled to the design system (chevron 12px in, via globals). */
export function FilterSelect({ id, label, value, onChange, options, allLabel }: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  allLabel: string
}) {
  return (
    <>
      <label htmlFor={id} className="sr-only">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}
        className="h-8 max-w-[220px] rounded-md border border-border-strong bg-surface pl-3 pr-9 text-[13px] text-ink">
        <option value="">{allLabel}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </>
  )
}

export function Pager({ page, total, size, onPage, busy }: { page: number; total: number; size: number; onPage: (p: number) => void; busy?: boolean }) {
  const from = total ? (page - 1) * size + 1 : 0
  const to = Math.min(page * size, total)
  const last = Math.max(1, Math.ceil(total / size))
  return (
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle px-5 py-3 text-[13px] text-ink-tertiary">
      <span aria-live="polite">{total ? `${from}–${to} of ${total.toLocaleString('en-NG')}` : 'No results'} · {size} per page</span>
      <span className="flex gap-2">
        <Button size="sm" disabled={page <= 1 || busy} onClick={() => onPage(page - 1)}>Previous</Button>
        <Button size="sm" disabled={page >= last || busy} onClick={() => onPage(page + 1)}>Next</Button>
      </span>
    </footer>
  )
}

export function TableLoading({ cols, rows = 8 }: { cols: number; rows?: number }) {
  return (
    <tbody aria-busy="true">
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} className="h-12 border-b border-border-subtle">
          {Array.from({ length: cols }, (_, c) => <td key={c} className="px-4"><Skeleton className="h-4 w-3/4" /></td>)}
        </tr>
      ))}
    </tbody>
  )
}

export function TableMessage({ cols, children, onRetry }: { cols: number; children: React.ReactNode; onRetry?: () => void }) {
  return (
    <tbody>
      <tr>
        <td colSpan={cols} className="px-5 py-10 text-center text-sm text-ink-secondary">
          <div className="grid justify-items-center gap-3" role={onRetry ? 'alert' : undefined}>
            <p>{children}</p>
            {onRetry && <Button size="sm" onClick={onRetry}><ArrowClockwise size={16} aria-hidden />Try again</Button>}
          </div>
        </td>
      </tr>
    </tbody>
  )
}

/**
 * A real link for a table row (works with keyboard, new tab, copy link) that opens the row's panel
 * instantly: plain clicks update the URL in place, so Back closes the panel again.
 */
export function RowLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a
      href={href}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
        e.preventDefault()
        window.history.pushState(null, '', href)
      }}
    >
      {children}
    </a>
  )
}
