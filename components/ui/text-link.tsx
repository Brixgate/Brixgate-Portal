import Link from 'next/link'
import { cn } from '@/lib/utils'

export function TextLink({ className, ...props }: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        'text-[13px] leading-[18px] font-medium text-ink underline decoration-border-strong underline-offset-[3px] transition-colors hover:decoration-ink',
        className
      )}
      {...props}
    />
  )
}
