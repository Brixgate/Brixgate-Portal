'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, LockSimple } from '@phosphor-icons/react'
import { apiClient, getApiError } from '@/lib/api-client'
import { AuthCardScreen, AuthHeading } from '@/components/auth/AuthCardScreen'
import { Button } from '@/components/ui/button'
import { Field, fieldDescription } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

export default function ForgotPasswordPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function validate(): boolean {
    if (!email.trim()) { setError('Email address is required.'); return false }
    if (!/\S+@\S+\.\S+/.test(email)) { setError('Enter a valid email address, like adunola.okafor@gmail.com.'); return false }
    setError('')
    return true
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) { document.getElementById('fp-email')?.focus(); return }

    setLoading(true)
    try {
      await apiClient.post('/auth/forgot-password', { email })
      router.push(`/forgot-password/check-email?email=${encodeURIComponent(email)}`)
    } catch (err) {
      // No account (404/422): still show check-email so we don't reveal which emails exist.
      const status = (err as { response?: { status?: number } })?.response?.status
      if (status === 404 || status === 422) {
        router.push(`/forgot-password/check-email?email=${encodeURIComponent(email)}`)
      } else {
        setError(getApiError(err))
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthCardScreen>
      <span className="grid size-10 place-items-center rounded-[10px] bg-sunken text-ink-secondary">
        <LockSimple size={20} aria-hidden />
      </span>
      <AuthHeading title="Forgot your password?">
        Enter the email you use for Brixgate and we&apos;ll send you a link to set a new one.
      </AuthHeading>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Field id="fp-email" label="Email address" error={error}>
          <Input
            id="fp-email"
            type="email"
            autoComplete="email"
            placeholder="e.g. adunola.okafor@gmail.com"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setError('') }}
            aria-invalid={!!error}
            aria-describedby={fieldDescription('fp-email', { error })}
            className="h-10"
          />
        </Field>
        <Button type="submit" variant="primary" size="lg" loading={loading} className="h-[42px] w-full">
          {loading ? 'Sending link…' : 'Send reset link'}
        </Button>
      </form>
      <Button asChild variant="ghost" size="sm" className="self-center">
        <Link href="/login">
          <ArrowLeft size={16} aria-hidden />
          Back to sign in
        </Link>
      </Button>
    </AuthCardScreen>
  )
}
