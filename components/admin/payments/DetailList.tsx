'use client'

import { useState } from 'react'
import { Check, Copy } from '@phosphor-icons/react'
import { toast } from 'sonner'

export function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <h3 className="font-display text-[13px] leading-[18px] font-semibold text-ink-secondary">{title}</h3>
      <dl className="grid grid-cols-[132px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[13px] leading-[18px]">{children}</dl>
    </section>
  )
}

export function DetailRow({ label, children, muted }: { label: string; children: React.ReactNode; muted?: boolean }) {
  return (
    <>
      <dt className="text-ink-tertiary">{label}</dt>
      <dd className={muted ? 'text-ink-tertiary' : 'min-w-0 [overflow-wrap:anywhere] text-ink'}>{children}</dd>
    </>
  )
}

/** A reference in Geist Mono with a copy button. */
export function CopyValue({ value, label }: { value?: string | null; label: string }) {
  const [copied, setCopied] = useState(false)
  if (!value) return <span className="text-ink-tertiary">—</span>
  async function copy() {
    try {
      await navigator.clipboard.writeText(value as string)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Couldn’t copy. Select the reference and copy it instead.')
    }
  }
  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <span className="min-w-0 font-mono text-xs [overflow-wrap:anywhere]">{value}</span>
      <button type="button" onClick={copy} aria-label={`Copy ${label}`} className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-tertiary hover:bg-sunken hover:text-ink">
        {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
      </button>
    </span>
  )
}
