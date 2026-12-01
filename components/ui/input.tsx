import * as React from 'react'
import { cn } from '@/lib/utils'

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'h-9 w-full rounded-md border border-border-strong bg-surface px-3 text-base leading-5 text-ink transition-colors placeholder:text-ink-tertiary hover:border-ink-tertiary focus:border-ink focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring disabled:bg-sunken disabled:text-ink-tertiary aria-invalid:border-danger sm:text-sm',
        className
      )}
      {...props}
    />
  )
)
Input.displayName = 'Input'

export { Input }
