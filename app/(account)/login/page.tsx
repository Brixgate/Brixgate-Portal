'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import { dashboardFor } from '@/lib/dashboard-for'
import { AuthFooter } from '@/components/auth/AuthFooter'
import { BrandLink } from '@/components/auth/BrandLink'
import { LoginForm } from '@/components/auth/LoginForm'
import { returnPath } from '@/lib/return-path'
import { SignInShowcase } from '@/components/auth/SignInShowcase'

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, isLoading } = useAuth()

  // Already signed in: go straight to the right portal.
  useEffect(() => {
    if (!isLoading && user) {
      router.replace(returnPath(searchParams) ?? dashboardFor(user.role))
    }
  }, [isLoading, user]) // eslint-disable-line react-hooks/exhaustive-deps

  return <LoginForm />
}

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh bg-surface font-sans text-sm leading-5 text-ink">
      <section className="flex min-w-0 flex-[1_1_520px] flex-col px-4 py-6 sm:px-12 sm:py-8">
        <BrandLink />
        <main className="flex flex-1 items-center justify-center py-12">
          <Suspense>
            <LoginContent />
          </Suspense>
        </main>
        <AuthFooter />
      </section>
      <SignInShowcase />
    </div>
  )
}
