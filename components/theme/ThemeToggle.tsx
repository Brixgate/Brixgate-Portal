'use client'

import { useEffect, useState } from 'react'
import { useTheme } from 'next-themes'
import { Moon, Sun } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'

const OPTIONS = [
  { value: 'light', label: 'Light theme', Icon: Sun },
  { value: 'dark', label: 'Dark theme', Icon: Moon },
] as const

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme()
  // The server doesn't know the saved theme, so mark the active one after mount.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  return (
    <div role="group" aria-label="Theme" className={cn('inline-flex gap-0.5 rounded-md bg-sunken p-0.5', className)}>
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = mounted && resolvedTheme === value
        return (
          <button
            key={value}
            type="button"
            aria-label={label}
            aria-pressed={active}
            onClick={() => setTheme(value)}
            className={cn(
              'grid h-6 w-7 place-items-center rounded-[5px] transition-colors',
              active ? 'bg-surface text-ink shadow-raised ring-1 ring-border' : 'text-ink-secondary hover:text-ink'
            )}
          >
            <Icon size={16} aria-hidden />
          </button>
        )
      })}
    </div>
  )
}
