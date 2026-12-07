'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import { apiClient, extractLoginData, getApiError } from '@/lib/api-client'
import { dashboardFor } from '@/lib/dashboard-for'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { Field, fieldDescription } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { returnPath } from '@/lib/return-path'
import { TextLink } from '@/components/ui/text-link'

interface FormErrors {
  email?: string
  password?: string
  form?: string
  /** The API said the email or password is wrong (other failures show its own message). */
  wrongDetails?: boolean
}

export function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { login } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [errors, setErrors] = useState<FormErrors>({})
  const [loading, setLoading] = useState(false)

  const passwordReset = searchParams.get('reset') === 'success'
  const sessionExpired = searchParams.get('reason') === 'session_expired'
  const inviteAccepted = searchParams.get('invited') === 'success'

  function validate(): boolean {
    const next: FormErrors = {}
    if (!email.trim()) next.email = 'Email address is required.'
    else if (!/\S+@\S+\.\S+/.test(email)) next.email = 'Enter a valid email address, like adunola.okafor@gmail.com.'
    if (!password) next.password = 'Password is required.'
    setErrors(next)
    const firstInvalid = next.email ? 'si-email' : next.password ? 'si-pass' : null
    if (firstInvalid) document.getElementById(firstInvalid)?.focus()
    return !firstInvalid
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return

    setLoading(true)
    setErrors({})
    try {
      const res = await apiClient.post('/auth/login', { email, password })
      const { token, user: rawUser } = extractLoginData(res.data)
      if (!token) throw new Error('No token returned from server.')

      // Passing rawUser lets auth-context skip GET /users/me.
      const loggedInUser = await login(token, rawUser ?? undefined)
      // Keep the spinner going until the next page mounts.
      router.push(returnPath(searchParams) ?? dashboardFor(loggedInUser?.role))
    } catch (err) {
      const message = getApiError(err)
      setErrors({ form: message, wrongDetails: /invalid email or password/i.test(message) })
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex w-full max-w-[380px] flex-col gap-5">
      <div className="grid gap-1.5">
        <h1 className="type-page-title text-ink">Sign in</h1>
        <p className="text-ink-secondary">Students, instructors and the Brixgate team all sign in here.</p>
      </div>

      {sessionExpired && !errors.form && <Banner tone="info">Your session expired due to inactivity. Please sign in again.</Banner>}
      {passwordReset && !errors.form && <Banner tone="success">Password reset. You can now sign in.</Banner>}
      {inviteAccepted && !errors.form && <Banner tone="success">Account created. Sign in to get started.</Banner>}
      {errors.form && (
        <Banner tone="danger">
          {errors.wrongDetails ? (
            <>
              That email and password don&apos;t match. Check both and try again, or{' '}
              <TextLink href="/forgot-password">reset your password</TextLink>.
            </>
          ) : (
            errors.form
          )}
        </Banner>
      )}

      <Field id="si-email" label="Email address" error={errors.email}>
        <Input
          id="si-email"
          type="email"
          autoComplete="email"
          placeholder="e.g. adunola.okafor@gmail.com"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setErrors((p) => ({ ...p, email: undefined })) }}
          aria-invalid={!!errors.email}
          aria-describedby={fieldDescription('si-email', { error: errors.email })}
          className="h-10"
        />
      </Field>

      <Field
        id="si-pass"
        label="Password"
        error={errors.password}
        action={<TextLink href="/forgot-password">Forgot password?</TextLink>}
      >
        <PasswordInput
          id="si-pass"
          autoComplete="current-password"
          value={password}
          onChange={(e) => { setPassword(e.target.value); setErrors((p) => ({ ...p, password: undefined })) }}
          aria-invalid={!!errors.password}
          aria-describedby={fieldDescription('si-pass', { error: errors.password })}
          className="h-10"
        />
      </Field>

      <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink-secondary">
        <input
          type="checkbox"
          checked={rememberMe}
          onChange={(e) => setRememberMe(e.target.checked)}
          className="size-4 cursor-pointer accent-ink"
        />
        Keep me signed in on this device
      </label>

      <Button type="submit" variant="primary" size="lg" loading={loading} className="h-[42px] w-full">
        {loading ? 'Signing in…' : 'Sign in'}
      </Button>

      <p className="text-center text-[13px] leading-[18px] text-ink-tertiary">
        Enrolled but haven&apos;t set a password yet? Use the link in your invite email.
      </p>
    </form>
  )
}
