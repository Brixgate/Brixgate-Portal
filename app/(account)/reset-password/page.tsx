'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft } from '@phosphor-icons/react'
import { apiClient, getApiError } from '@/lib/api-client'
import { passwordError } from '@/lib/password-rules'
import { AuthCardScreen, AuthHeading } from '@/components/auth/AuthCardScreen'
import { PasswordChecklist } from '@/components/auth/PasswordChecklist'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { Field, fieldDescription } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'

interface FormErrors {
  fullName?: string
  password?: string
  confirm?: string
  form?: string
}

function ResetPasswordContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token') ?? ''
  // ?newuser=true: the user was added by email only, so there is no name on record.
  const isNewUser = searchParams.get('newuser') === 'true'

  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [loading, setLoading] = useState(false)

  const matches = confirm.length > 0 && confirm === password
  const mismatch = confirm.length > 0 && confirm !== password
  const confirmError = errors.confirm ?? (mismatch ? "The passwords don't match yet." : undefined)
  const confirmHint = matches ? <span className="text-success">Passwords match.</span> : undefined

  function validate(): boolean {
    const next: FormErrors = {}
    if (isNewUser) {
      if (!fullName.trim()) next.fullName = 'Full name is required.'
      else if (fullName.trim().split(/\s+/).length < 2) next.fullName = 'Please enter your first and last name.'
    }
    next.password = passwordError(password)
    if (!confirm) next.confirm = 'Please confirm your password.'
    else if (mismatch) next.confirm = 'Passwords do not match.'
    setErrors(next)
    const firstInvalid = next.fullName ? 'sp-name' : next.password ? 'sp-pass' : next.confirm ? 'sp-confirm' : null
    if (firstInvalid) document.getElementById(firstInvalid)?.focus()
    return !firstInvalid
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return

    setLoading(true)
    setErrors({})
    try {
      // The endpoint doesn't accept a name yet, so fullName is collected but not sent.
      await apiClient.post('/auth/reset-password', {
        token,
        new_password: password,
        confirm_password: confirm,
      })
      router.push('/login?reset=success')
    } catch (err) {
      setErrors({ form: getApiError(err) })
    } finally {
      setLoading(false)
    }
  }

  const idleLabel = isNewUser ? 'Create account' : 'Set new password'
  const busyLabel = isNewUser ? 'Setting up…' : 'Saving…'

  return (
    <>
      <AuthHeading title={isNewUser ? 'Set up your account' : 'Set your new password'}>
        {isNewUser
          ? 'Welcome to Brixgate. Add your name and choose a password to finish setting up.'
          : "Choose a strong password for your Brixgate account. You'll use it each time you sign in."}
      </AuthHeading>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {isNewUser && (
          <Field id="sp-name" label="Full name" error={errors.fullName}>
            <Input
              id="sp-name"
              autoComplete="name"
              placeholder="e.g. Adunola Okafor"
              value={fullName}
              onChange={(e) => { setFullName(e.target.value); setErrors((p) => ({ ...p, fullName: undefined })) }}
              aria-invalid={!!errors.fullName}
              aria-describedby={fieldDescription('sp-name', { error: errors.fullName })}
              className="h-10"
            />
          </Field>
        )}
        <div className="grid gap-2.5">
          <Field id="sp-pass" label="New password" error={errors.password}>
            <PasswordInput
              id="sp-pass"
              autoComplete="new-password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setErrors((p) => ({ ...p, password: undefined, confirm: undefined })) }}
              aria-invalid={!!errors.password}
              aria-describedby={[fieldDescription('sp-pass', { error: errors.password }), 'sp-rules'].filter(Boolean).join(' ')}
              className="h-10"
            />
          </Field>
          <PasswordChecklist id="sp-rules" password={password} />
        </div>
        <Field id="sp-confirm" label="Confirm password" error={confirmError} hint={confirmHint}>
          <PasswordInput
            id="sp-confirm"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => { setConfirm(e.target.value); setErrors((p) => ({ ...p, confirm: undefined })) }}
            aria-invalid={!!confirmError}
            aria-describedby={fieldDescription('sp-confirm', { hint: confirmHint, error: confirmError })}
            className="h-10"
          />
        </Field>
        {errors.form && <Banner tone="danger">{errors.form}</Banner>}
        <Button type="submit" variant="primary" size="lg" loading={loading} className="mt-1 h-[42px] w-full">
          {loading ? busyLabel : idleLabel}
        </Button>
      </form>
      <Button asChild variant="ghost" size="sm" className="self-center">
        <Link href="/login">
          <ArrowLeft size={16} aria-hidden />
          Back to sign in
        </Link>
      </Button>
    </>
  )
}

export default function ResetPasswordPage() {
  return (
    <AuthCardScreen wide>
      <Suspense>
        <ResetPasswordContent />
      </Suspense>
    </AuthCardScreen>
  )
}
