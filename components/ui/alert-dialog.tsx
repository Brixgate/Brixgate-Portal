'use client'

import * as React from 'react'
import * as AD from '@radix-ui/react-alert-dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Confirm a destructive action. Esc and Cancel close it and return focus to the trigger. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, busy, onConfirm }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  description: React.ReactNode
  confirmLabel: string
  busy?: boolean
  onConfirm: () => void
}) {
  return (
    <AD.Root open={open} onOpenChange={onOpenChange}>
      <AD.Portal>
        <AD.Overlay className="fixed inset-0 z-50 bg-ink/30 data-[state=open]:animate-[fade-in_.15s_ease-out] motion-reduce:animate-none" />
        <AD.Content className={cn('fixed top-1/2 left-1/2 z-50 grid w-[calc(100vw-32px)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-lg border border-border bg-surface p-6 text-ink shadow-dialog')}>
          <AD.Title className="font-display text-lg font-semibold">{title}</AD.Title>
          <AD.Description className="text-sm text-ink-secondary">{description}</AD.Description>
          <div className="flex justify-end gap-2">
            <AD.Cancel asChild><Button disabled={busy}>Cancel</Button></AD.Cancel>
            <Button variant="destructive" loading={busy} onClick={onConfirm}>{busy ? 'Working…' : confirmLabel}</Button>
          </div>
        </AD.Content>
      </AD.Portal>
    </AD.Root>
  )
}
