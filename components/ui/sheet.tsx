'use client'

import * as React from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'

const Sheet = Dialog.Root
const SheetTrigger = Dialog.Trigger
const SheetClose = Dialog.Close

/** Right-hand panel, max 480px. Esc and the close button return focus to the trigger. */
function SheetContent({ className, children, label, ...props }: React.ComponentPropsWithoutRef<typeof Dialog.Content> & { label: string }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/20 data-[state=open]:animate-[fade-in_.15s_ease-out] motion-reduce:animate-none" />
      <Dialog.Content
        aria-describedby={undefined}
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-full max-w-[480px] flex-col border-l border-border bg-surface text-ink shadow-dialog outline-none',
          'data-[state=open]:animate-[bx-sheet-in_.24s_var(--ease-out-expo)] motion-reduce:animate-none',
          className
        )}
        {...props}
      >
        <Dialog.Title className="sr-only">{label}</Dialog.Title>
        {children}
        <Dialog.Close className="absolute top-4 right-4 grid size-8 place-items-center rounded-md text-ink-tertiary hover:bg-sunken hover:text-ink" aria-label="Close">
          <X size={18} aria-hidden />
        </Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  )
}

function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('border-b border-border-subtle px-6 pt-5 pb-4 pr-14', className)} {...props} />
}
function SheetBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('grid flex-1 content-start gap-6 overflow-y-auto px-6 py-5', className)} {...props} />
}
function SheetFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex gap-2 border-t border-border px-6 py-4', className)} {...props} />
}

export { Sheet, SheetTrigger, SheetClose, SheetContent, SheetHeader, SheetBody, SheetFooter }
