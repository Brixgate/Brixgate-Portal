'use client'

import { Toaster as Sonner } from 'sonner'
import { useTheme } from 'next-themes'

export function Toaster() {
  const { resolvedTheme } = useTheme()
  return (
    <Sonner
      position="bottom-right"
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
      closeButton
      toastOptions={{
        classNames: {
          toast: 'rounded-lg! border-border! bg-surface! text-ink! shadow-popover! font-sans!',
          title: 'text-sm font-medium',
          description: 'text-[13px]! leading-[18px]! text-ink-secondary!',
        },
      }}
    />
  )
}
