import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { CircleNotch } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-transparent font-sans text-sm leading-5 font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
  {
    variants: {
      variant: {
        // One primary per screen.
        primary:
          'bg-brand-strong text-ink-inverse shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(196,23,58,.3)] hover:bg-brand-hover',
        secondary: 'border-border bg-surface text-ink shadow-raised hover:border-border-strong hover:bg-surface-subtle',
        ghost: 'bg-transparent text-ink-secondary hover:bg-sunken hover:text-ink',
        dark: 'bg-ink text-surface hover:bg-ink/90',
        destructive: 'border-brand-border bg-surface text-danger-text hover:bg-brand-tint',
      },
      size: {
        sm: 'h-8 px-2.5 text-[13px]',
        default: 'h-9 px-3.5',
        lg: 'h-10 px-[18px]',
        icon: 'size-8 p-0',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'default' },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  /** Shows a spinner and blocks repeat clicks; keep the label ("Saving…"). */
  loading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, size }), className)
    if (asChild) {
      return (
        <Slot className={classes} ref={ref} {...props}>
          {children}
        </Slot>
      )
    }
    return (
      <button className={classes} ref={ref} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
        {loading && <CircleNotch size={18} className="animate-spin motion-reduce:animate-none" aria-hidden />}
        {children}
      </button>
    )
  }
)
Button.displayName = 'Button'

export { Button, buttonVariants }
