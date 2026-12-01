'use client'

import * as React from 'react'
import { WarningCircle } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'

interface FieldProps {
  id: string
  label: React.ReactNode
  hint?: React.ReactNode
  error?: string
  /** Shown on the right of the label, e.g. a "Forgot password?" link. */
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
}

/** Ids the control should point to with aria-describedby. */
export function fieldDescription(id: string, { hint, error }: { hint?: unknown; error?: string }): string | undefined {
  if (error) return `${id}-error`
  return hint ? `${id}-hint` : undefined
}

export function Field({ id, label, hint, error, action, className, children }: FieldProps) {
  return (
    <div className={cn('grid gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] leading-[18px] font-medium text-ink">
          {label}
        </label>
        {action}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1 text-xs leading-4 text-danger-text">
          <WarningCircle size={14} className="shrink-0" aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs leading-4 text-ink-tertiary">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
