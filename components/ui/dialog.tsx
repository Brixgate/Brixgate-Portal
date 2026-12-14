'use client'

import * as React from 'react'
import * as D from '@radix-ui/react-dialog'
import { X } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'

/** Centred dialog, max 560px. Esc and the close button return focus to the trigger. */
export function FormDialog({ open, onOpenChange, title, description, children, footer, className }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  description?: React.ReactNode
  children: React.ReactNode
  footer: React.ReactNode
  className?: string
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-ink/30 data-[state=open]:animate-[fade-in_.15s_ease-out] motion-reduce:animate-none" />
        <D.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn('fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-48px)] w-[calc(100vw-32px)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border border-border bg-surface text-ink shadow-dialog outline-none', className)}
        >
          <div className="border-b border-border-subtle px-6 pt-5 pb-4 pr-14">
            <D.Title className="font-display text-lg font-semibold">{title}</D.Title>
            {description && <D.Description className="mt-1 text-[13px] text-ink-secondary">{description}</D.Description>}
          </div>
          <div className="grid gap-4 overflow-y-auto px-6 py-5">{children}</div>
          <div className="flex justify-end gap-2 border-t border-border px-6 py-4">{footer}</div>
          <D.Close className="absolute top-4 right-4 grid size-8 place-items-center rounded-md text-ink-tertiary hover:bg-sunken hover:text-ink" aria-label="Close">
            <X size={18} aria-hidden />
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

/** Amount input with a ₦ or $ prefix. */
export function MoneyInput({ id, currency, value, onChange, invalid, describedBy }: {
  id: string; currency: string; value: string; onChange: (v: string) => void; invalid?: boolean; describedBy?: string
}) {
  const symbol = currency === 'USD' ? '$' : currency === 'NGN' ? '₦' : currency
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ink-tertiary" aria-hidden>{symbol}</span>
      <input id={id} inputMode="decimal" value={value} aria-invalid={invalid || undefined} aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))}
        className="h-9 w-full rounded-md border border-border-strong bg-surface pr-3 pl-8 text-sm tabular-nums text-ink hover:border-ink-tertiary focus:border-ink focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring aria-invalid:border-danger" />
    </div>
  )
}
