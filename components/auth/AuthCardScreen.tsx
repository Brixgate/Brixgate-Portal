import { AuthFooter } from '@/components/auth/AuthFooter'
import { BrandLink } from '@/components/auth/BrandLink'
import { cn } from '@/lib/utils'

/** Full page with one centred card: forgot password, check email, set password. */
export function AuthCardScreen({ wide = false, children }: { wide?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas px-4 py-6 font-sans text-sm leading-5 text-ink sm:px-12 sm:py-8">
      <BrandLink />
      <main className="flex flex-1 items-center justify-center py-10 sm:py-12">
        <div
          className={cn(
            'flex w-full flex-col gap-5 rounded-lg border border-border bg-surface p-6 shadow-card sm:p-8',
            wide ? 'max-w-[440px]' : 'max-w-[420px]'
          )}
        >
          {children}
        </div>
      </main>
      <AuthFooter />
    </div>
  )
}

export function AuthHeading({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <h1 className="type-auth-title text-ink">{title}</h1>
      <p className="text-ink-secondary">{children}</p>
    </div>
  )
}
