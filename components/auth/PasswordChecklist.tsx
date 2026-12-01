'use client'

import { CheckCircle, Circle } from '@phosphor-icons/react'
import { PASSWORD_RULES } from '@/lib/password-rules'
import { cn } from '@/lib/utils'

const METER = ['w-0 bg-ink-faint', 'w-1/3 bg-ink-faint', 'w-2/3 bg-warning', 'w-full bg-success']

export function PasswordChecklist({ id, password }: { id: string; password: string }) {
  const score = PASSWORD_RULES.filter((rule) => rule.test(password)).length
  return (
    <div className="grid gap-2.5">
      <div className="h-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
        <div
          className={cn(
            'h-full rounded-full transition-[width,background-color] duration-[450ms] ease-out-expo motion-reduce:transition-none',
            METER[score]
          )}
        />
      </div>
      <ul id={id} aria-label="Password requirements" aria-live="polite" className="grid gap-1.5">
        {PASSWORD_RULES.map(({ key, label, test }) => {
          const met = test(password)
          const Icon = met ? CheckCircle : Circle
          return (
            <li
              key={key}
              className={cn('flex items-center gap-2 text-xs leading-4 transition-colors', met ? 'text-success' : 'text-ink-tertiary')}
            >
              <Icon
                size={14}
                className={cn('shrink-0 transition-transform duration-300 ease-pop motion-reduce:transition-none', met && 'scale-[1.12]')}
                aria-hidden
              />
              {label}
              <span className="sr-only">{met ? ' (done)' : ' (not yet)'}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
