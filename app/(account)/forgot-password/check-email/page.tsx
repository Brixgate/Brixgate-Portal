'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Check, EnvelopeSimple } from '@phosphor-icons/react'
import { apiClient, getApiError } from '@/lib/api-client'
import { AuthCardScreen, AuthHeading } from '@/components/auth/AuthCardScreen'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'

function CheckEmailContent() {
  const email = useSearchParams().get('email')
  const [sends, setSends] = useState(0)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState('')

  async function handleResend() {
    if (!email) return
    setResending(true)
    setError('')
    try {
      await apiClient.post('/auth/forgot-password', { email })
      setSends((n) => n + 1)
    } catch (err) {
      // Same rule as the first request: don't reveal which emails exist.
      const status = (err as { response?: { status?: number } })?.response?.status
      if (status === 404 || status === 422) setSends((n) => n + 1)
      else setError(getApiError(err))
    } finally {
      setResending(false)
    }
  }

  return (
    <>
      <span key={sends} className="relative grid size-11 place-items-center rounded-lg bg-success-tint text-success">
        <EnvelopeSimple size={20} className="animate-send" aria-hidden />
        <span className="animate-pop absolute -top-[5px] -right-[5px] grid size-[18px] place-items-center rounded-full bg-success text-surface ring-2 ring-surface">
          <Check size={11} weight="bold" aria-hidden />
        </span>
      </span>
      <AuthHeading title="Check your email">
        If <b className="font-medium break-words text-ink">{email ?? 'your email address'}</b> has a Brixgate account, a reset link is on its
        way. It expires in 30 minutes.
      </AuthHeading>
      <ul className="grid gap-2 rounded-[10px] border border-border-subtle bg-surface-subtle px-4 py-3.5 text-[13px] leading-[18px] text-ink-secondary">
        <li>Can&apos;t see it? Check your spam or promotions folder.</li>
        {email && <li>Still nothing after 5 minutes? Send it again below.</li>}
      </ul>
      {sends > 0 && !error && (
        <p key={`sent-${sends}`} role="status" className="animate-rise text-[13px] leading-[18px] text-success">
          Sent again. Check your inbox.
        </p>
      )}
      {error && <Banner tone="danger">{error}</Banner>}
      <div className="flex gap-2">
        {email && (
          <Button type="button" variant="secondary" loading={resending} onClick={handleResend} className="flex-1">
            {resending ? 'Sending…' : 'Resend link'}
          </Button>
        )}
        <Button asChild variant="dark" className="flex-1">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    </>
  )
}

export default function ForgotPasswordCheckEmailPage() {
  return (
    <AuthCardScreen>
      <Suspense>
        <CheckEmailContent />
      </Suspense>
    </AuthCardScreen>
  )
}
