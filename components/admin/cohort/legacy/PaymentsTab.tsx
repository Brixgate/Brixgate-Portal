'use client'

// Moved verbatim from app/(admin-portal)/admin/cohorts/[cohortId]/page.tsx (Thu 3 Dec 2026).
// Rebuilt tab by tab to the approved design; until then this file must keep its exact behaviour.

import { useState, useEffect, useCallback } from 'react'
import { Loading01Icon, CheckmarkCircle01Icon, AlertCircleIcon, PencilEdit01Icon, Cancel01Icon, UserAdd01Icon, Payment01Icon, Invoice01Icon, UserBlock01Icon, RefreshIcon, Time01Icon } from 'hugeicons-react'
import { apiClient, unwrap, getApiError } from '@/lib/api-client'


// ── Enrollment Finance types ──────────────────────────────────────────────────
export interface PricingPlan {
  id: number; title?: string; plan_type?: string; status?: string
  currency?: string
}
export interface PricingBreakdown {
  id: number; currency?: string; base_price?: number; final_price?: number
}
export interface PaymentOption {
  id: number; title?: string; payment_mode?: string; paymentMode?: string
  installment_count?: number; initial_payment_percent?: number
  number_of_installments?: number
}

// Symbol for a breakdown's own currency (the list mixes NGN, USD and GBP).
export const CURRENCY_SYMBOL: Record<string, string> = { NGN: '₦', USD: '$', GBP: '£' }
export function priceLabel(currency: string | undefined, amount: number) {
  const code = (currency ?? '').toUpperCase()
  const sym = CURRENCY_SYMBOL[code]
  return sym ? `${sym}${amount.toLocaleString()}` : `${code} ${amount.toLocaleString()}`
}

// Options often share the plan's title, so add the mode and installment count.
export function optionLabel(o: PaymentOption) {
  const mode = (o.payment_mode ?? o.paymentMode ?? '').replace(/_/g, ' ').toLowerCase()
  const n = o.number_of_installments ?? o.installment_count
  const parts = [o.title, mode && mode.charAt(0).toUpperCase() + mode.slice(1), n ? `${n} installments` : '']
  return parts.filter(Boolean).join(' · ')
}
export interface EnrollmentPlan {
  id: number
  payment_mode?: string
  currency?: string
  original_amount?: number; total_amount?: number
  amount_paid?: number; outstanding_amount?: number
  status?: string; access_status?: string
  next_due_date?: string
  installments?: InstallmentRow[]
  payments?: PaymentRow[]
  price_adjustments?: AdjustmentRow[]
}
export interface InstallmentRow {
  id: number; installment_number?: number; amount?: number; due_amount?: number
  amount_paid?: number; outstanding?: number; status?: string; due_date?: string
}
export interface PaymentRow {
  id: number; amount?: number; method?: string; payment_method?: string
  reference?: string; status?: string; collected_at?: string; created_at?: string
  recorded_by_admin_id?: number
}
export interface AdjustmentRow {
  id: number; type?: string; amount?: number
  previous_total?: number; revised_total?: number
  reason?: string; created_at?: string
}

export interface EnrollUser { id: number; name?: string; email?: string; role?: string }

// The users API has no search parameter and returns at most 100 per page,
// so load every user page by page.
export async function fetchAllUsers(): Promise<EnrollUser[]> {
  const all: EnrollUser[] = []
  for (let page = 1; page <= 50; page++) {
    const res = await apiClient.get(`/admin/users?page=${page}&size=100`)
    const d = unwrap<{ users?: EnrollUser[]; pagination?: { has_next?: boolean } }>(res.data)
    all.push(...(Array.isArray(d?.users) ? d.users : []))
    if (!d?.pagination?.has_next) break
  }
  return all
}

export const sameEmail = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()

// Match every typed word against name + email; names/emails that start with
// the text come first. Show the closest 8.
export function matchUsers(users: EnrollUser[], query: string): EnrollUser[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const words = q.split(/\s+/)
  return users
    .filter(u => {
      const hay = `${u.name ?? ''} ${u.email ?? ''}`.toLowerCase()
      return words.every(w => hay.includes(w))
    })
    .sort((a, b) => {
      const score = (u: EnrollUser) =>
        ((u.email ?? '').toLowerCase().startsWith(q) || (u.name ?? '').toLowerCase().startsWith(q)) ? 0 : 1
      return score(a) - score(b)
    })
    .slice(0, 8)
}

// ── Enroll Student Modal ───────────────────────────────────────────────────────
export function EnrollStudentModal({
  cohortId, programId, onClose, onSuccess,
}: { cohortId: string; programId: number | null; onClose: () => void; onSuccess: () => void }) {
  // Step: user | plan | submit
  const [step, setStep] = useState<'user' | 'plan' | 'submit'>('user')

  // User selection
  const [userSearch,   setUserSearch]   = useState('')
  const [allUsers,     setAllUsers]     = useState<EnrollUser[]>([])
  const [searchingUser,setSearchingUser] = useState(false)
  const [usersError,   setUsersError]   = useState('')
  const [selectedUser, setSelectedUser] = useState<{ id: number; name?: string; email?: string } | null>(null)
  const [createMode,   setCreateMode]   = useState(false)
  const [newName,      setNewName]      = useState('')
  const [newEmail,     setNewEmail]     = useState('')
  const [creatingUser, setCreatingUser] = useState(false)
  const [createError,  setCreateError]  = useState('')

  // Plan selection
  const [plans,        setPlans]        = useState<PricingPlan[]>([])
  const [selectedPlan, setSelectedPlan] = useState<PricingPlan | null>(null)
  const [loadingPlans, setLoadingPlans] = useState(false)
  const [plansError,   setPlansError]   = useState('')

  const [breakdowns,       setBreakdowns]       = useState<PricingBreakdown[]>([])
  const [selectedBreakdown,setSelectedBreakdown] = useState<PricingBreakdown | null>(null)
  const [loadingBreakdowns,setLoadingBreakdowns] = useState(false)

  const [options,        setOptions]        = useState<PaymentOption[]>([])
  const [selectedOption, setSelectedOption] = useState<PaymentOption | null | 'FULL'>('FULL')
  const [loadingOptions, setLoadingOptions] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitSuccess, setSubmitSuccess] = useState(false)

  // Load every user once and filter them as the admin types.
  useEffect(() => {
    let cancelled = false
    async function loadAll() {
      setSearchingUser(true); setUsersError('')
      try {
        const all = await fetchAllUsers()
        if (!cancelled) setAllUsers(all)
      } catch (e) {
        if (!cancelled) setUsersError(getApiError(e))
      } finally {
        if (!cancelled) setSearchingUser(false)
      }
    }
    loadAll()
    return () => { cancelled = true }
  }, [])

  const userResults = matchUsers(allUsers, userSearch)

  // Load plans when entering plan step.
  // Pricing plans belong to the programme, not the cohort: the API returns none
  // when cohort_id is added, so filter by programme only. The list comes back
  // under `plans`; only ACTIVE plans can be used for a new enrolment.
  useEffect(() => {
    if (step !== 'plan' || !programId) return
    setLoadingPlans(true); setPlansError('')
    apiClient.get(`/admin/pricing-plans?program_id=${programId}`)
      .then(r => {
        const d = unwrap<{ plans?: PricingPlan[]; pricing_plans?: PricingPlan[] } | PricingPlan[]>(r.data)
        const list = Array.isArray(d) ? d : (d?.plans ?? d?.pricing_plans ?? [])
        setPlans(list.filter(p => !p.status || p.status.toUpperCase() === 'ACTIVE'))
      })
      .catch(e => { setPlans([]); setPlansError(getApiError(e)) })
      .finally(() => setLoadingPlans(false))
  }, [step, programId])

  // Load breakdowns when plan selected
  useEffect(() => {
    if (!selectedPlan) { setBreakdowns([]); setSelectedBreakdown(null); return }
    setLoadingBreakdowns(true)
    apiClient.get(`/admin/pricing-plans/${selectedPlan.id}/breakdowns`)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then(r => { const d = unwrap<any>(r.data); setBreakdowns(Array.isArray(d?.breakdowns) ? d.breakdowns : Array.isArray(d) ? d : []) })
      .catch(() => setBreakdowns([]))
      .finally(() => setLoadingBreakdowns(false))
  }, [selectedPlan])

  // Load payment options when breakdown selected
  useEffect(() => {
    if (!selectedPlan || !selectedBreakdown) { setOptions([]); setSelectedOption('FULL'); return }
    setLoadingOptions(true)
    apiClient.get(`/admin/pricing-plans/${selectedPlan.id}/breakdowns/${selectedBreakdown.id}/payment-options`)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then(r => { const d = unwrap<any>(r.data); setOptions(Array.isArray(d?.payment_options) ? d.payment_options : Array.isArray(d) ? d : []) })
      .catch(() => setOptions([]))
      .finally(() => setLoadingOptions(false))
  }, [selectedPlan, selectedBreakdown])

  function pickUser(u: EnrollUser) {
    setSelectedUser({ id: u.id, name: u.name, email: u.email })
    setCreateMode(false); setNewName(''); setNewEmail(''); setCreateError('')
  }

  async function handleCreateUser() {
    const name = newName.trim()
    const email = newEmail.trim()
    if (!name || !email) return
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setCreateError('Enter a valid email address.'); return }

    // The account may already exist: select it instead of creating a duplicate.
    const existing = allUsers.find(u => sameEmail(u.email, email))
    if (existing) { pickUser(existing); return }

    setCreatingUser(true); setCreateError('')
    try {
      const res = await apiClient.post('/admin/users', { name, email, role: 'PROSPECT' })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw = unwrap<any>(res.data)
      const u = raw?.user ?? raw?.data?.user ?? raw?.data ?? raw
      let created: EnrollUser | undefined = typeof u?.id === 'number' ? { id: u.id, name: u.name ?? name, email: u.email ?? email } : undefined
      // If the reply has no id, find the new account in the user list.
      if (!created) {
        const all = await fetchAllUsers()
        setAllUsers(all)
        created = all.find(x => sameEmail(x.email, email))
      }
      if (!created) { setCreateError('The account was created but could not be loaded. Search for it by email above.'); return }
      setAllUsers(prev => prev.some(x => x.id === created!.id) ? prev : [...prev, created!])
      pickUser(created)
    } catch (e) {
      // e.g. the email is already registered but was not in the loaded list
      const msg = getApiError(e)
      try {
        const all = await fetchAllUsers()
        setAllUsers(all)
        const found = all.find(x => sameEmail(x.email, email))
        if (found) { pickUser(found); return }
      } catch { /* keep the original error below */ }
      const taken = /already (taken|registered)/i.test(msg)
      setCreateError(taken
        ? `${email} is already registered, but that account isn't in the user list. Ask the backend team to check it, or try another email.`
        : (msg || 'Could not create the account. Try again.'))
    } finally { setCreatingUser(false) }
  }

  async function handleSubmit() {
    if (!selectedUser || !selectedPlan || !selectedBreakdown) return
    setSubmitting(true); setSubmitError('')
    try {
      const body: Record<string, unknown> = {
        user_id: selectedUser.id,
        program_id: programId,
        cohort_id: Number(cohortId),
        pricing_plan_id: selectedPlan.id,
        pricing_breakdown_id: selectedBreakdown.id,
      }
      if (selectedOption && selectedOption !== 'FULL' && typeof selectedOption === 'object') {
        body.payment_option_id = (selectedOption as PaymentOption).id
      }
      await apiClient.post('/admin/enrollment-payment-plans/prospect-enrollments', body)
      setSubmitSuccess(true)
      setTimeout(() => { onSuccess(); onClose() }, 1500)
    } catch (e) {
      const msg = getApiError(e)
      // The API allows one payment plan per enrolment and has no way to change or cancel one yet.
      setSubmitError(/payment plan already exists/i.test(msg)
        ? `${selectedUser.name || selectedUser.email || 'This student'} already has a payment plan in this cohort, so a second one can't be added. Find them in the Payments list and record their payment there. To move them to a different plan, ask the backend team: the API can't change or cancel a plan yet.`
        : msg)
    }
    finally { setSubmitting(false) }
  }

  const canProceedToStep2 = !!selectedUser && !!programId
  const canSubmit = !!selectedUser && !!selectedPlan && !!selectedBreakdown

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-12 shadow-lg w-full max-w-[480px] flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f3f4f6]">
          <h3 className="text-[15px] font-bold text-text-pri font-display">Enroll Student</h3>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-[#f3f4f6]">
            <Cancel01Icon size={15} color="#4b5563" strokeWidth={1.5} />
          </button>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-0 px-6 py-3 border-b border-[#f3f4f6]">
          {(['user', 'plan'] as const).map((s, i) => (
            <div key={s} className="flex items-center gap-0">
              <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold font-display ${step === s || (s === 'user' && step === 'submit') || (s === 'plan' && step === 'submit') ? 'bg-[#fef2f2] text-[#d51520]' : 'text-text-mute'}`}>
                <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] ${step === s ? 'bg-[#d51520] text-white' : 'bg-border-def text-text-sec'}`}>{i + 1}</span>
                {s === 'user' ? 'Student' : 'Pricing'}
              </div>
              {i === 0 && <div className="w-6 h-px bg-border-def" />}
            </div>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {submitSuccess ? (
            <div className="flex flex-col items-center py-8 gap-3">
              <div className="w-12 h-12 rounded-full bg-status-success-bg flex items-center justify-center">
                <CheckmarkCircle01Icon size={24} color="#027a48" strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold text-[#027a48] font-display">Enrollment application created</p>
              <p className="text-[12px] text-[#4b5563] font-body text-center">The student has been registered. They&apos;ll receive an email to set up their password.</p>
            </div>
          ) : step === 'user' ? (
            <>
              <div>
                <p className="text-[12px] font-semibold text-[#374151] font-display mb-2">Find existing student</p>
                <div className="relative">
                  <input
                    value={userSearch}
                    onChange={e => { setUserSearch(e.target.value); setSelectedUser(null) }}
                    placeholder="Search by name or email…"
                    className="w-full h-9 pl-9 pr-3 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]"
                  />
                  <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-mute" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607z" />
                  </svg>
                  {searchingUser && <Loading01Icon size={13} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-text-mute" strokeWidth={1.5} />}
                </div>
                {usersError && <p className="text-[11px] text-[#d51520] font-body mt-1">Couldn&apos;t load users: {usersError}</p>}
                {!searchingUser && !usersError && userSearch.trim() && userResults.length === 0 && !selectedUser && (
                  <p className="text-[11px] text-[#9ca3af] font-body mt-1">No user matches &ldquo;{userSearch.trim()}&rdquo;. Create a new student account below.</p>
                )}
                {userResults.length > 0 && !selectedUser && (
                  <div className="mt-1 border border-border-def rounded-8 overflow-hidden divide-y divide-[#f3f4f6]">
                    {userResults.map(u => (
                      <button key={u.id} onClick={() => { setSelectedUser(u); setUserSearch(u.name ?? u.email ?? '') }} className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-[#fafafa] transition-colors text-left">
                        <div className="w-7 h-7 rounded-full bg-[#fef2f2] flex items-center justify-center shrink-0">
                          <span className="text-[10px] font-bold text-[#d51520] font-display">{(u.name ?? u.email ?? '?').slice(0, 2).toUpperCase()}</span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold text-text-pri font-display truncate">{u.name ?? '—'}</p>
                          <p className="text-[11px] text-text-sec font-body truncate">{u.email}</p>
                        </div>
                        <span className="ml-auto text-[10px] text-text-mute font-body shrink-0">{u.role}</span>
                      </button>
                    ))}
                  </div>
                )}
                {selectedUser && (
                  <div className="mt-2 flex items-center gap-2.5 px-3 py-2 bg-[#f0fdf4] border border-[#bbf7d0] rounded-8">
                    <CheckmarkCircle01Icon size={14} color="#027a48" strokeWidth={1.5} />
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-[#027a48] font-display truncate">{selectedUser.name}</p>
                      <p className="text-[11px] text-[#4b5563] font-body truncate">{selectedUser.email}</p>
                    </div>
                    <button onClick={() => { setSelectedUser(null); setUserSearch('') }} className="ml-auto text-text-mute hover:text-[#374151]">
                      <Cancel01Icon size={12} strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-[#f3f4f6]" />
                <span className="text-[11px] text-text-mute font-body">or</span>
                <div className="flex-1 h-px bg-[#f3f4f6]" />
              </div>

              <div>
                <button
                  onClick={() => { setCreateMode(v => !v); setCreateError('') }}
                  className="text-[12px] font-semibold text-[#d51520] font-display hover:underline"
                >
                  {createMode ? 'Cancel — find existing instead' : '+ Create new student account'}
                </button>
                {createMode && (
                  <div className="mt-3 space-y-2.5">
                    <div>
                      <label className="text-[11px] font-medium text-[#374151] font-body block mb-1">Full Name</label>
                      <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Adunola Okafor"
                        className="w-full h-9 px-3 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-[#374151] font-body block mb-1">Email Address</label>
                      <input value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="adunola.okafor@gmail.com" type="email"
                        className="w-full h-9 px-3 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
                    </div>
                    <button
                      onClick={handleCreateUser}
                      disabled={creatingUser || !newName.trim() || !newEmail.trim()}
                      className="h-9 px-4 bg-text-pri text-white text-[12px] font-semibold font-display rounded-8 disabled:opacity-50 flex items-center gap-1.5 transition-colors"
                    >
                      {creatingUser && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
                      Create &amp; Select
                    </button>
                    {createError && (
                      <p role="alert" className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body bg-[#fef2f2] border border-[#fecdca] rounded-[8px] px-3 py-2">
                        <AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {createError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {!programId && (
                <p className="text-[12px] text-icon-gold font-body bg-status-warning-bg border border-[#fde68a] rounded-8 px-3 py-2">
                  Programme ID could not be resolved for this cohort. Pricing plans cannot be loaded.
                </p>
              )}
            </>
          ) : (
            // Step 2: Pricing
            <>
              <div className="flex items-center gap-2 px-3 py-2 bg-bg-hover border border-border-def rounded-8">
                <div className="w-6 h-6 rounded-full bg-[#fef2f2] flex items-center justify-center shrink-0">
                  <span className="text-[9px] font-bold text-[#d51520] font-display">{(selectedUser?.name ?? '?').slice(0, 2).toUpperCase()}</span>
                </div>
                <p className="text-[12px] font-medium text-[#374151] font-body truncate">{selectedUser?.name} · {selectedUser?.email}</p>
              </div>

              {/* Pricing plan */}
              <div>
                <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Pricing Plan</label>
                {loadingPlans ? <div className="h-9 bg-[#f3f4f6] rounded-6 animate-pulse" /> : (
                  <select
                    value={selectedPlan?.id ?? ''}
                    onChange={e => {
                      const p = plans.find(pl => String(pl.id) === e.target.value) ?? null
                      setSelectedPlan(p); setSelectedBreakdown(null); setSelectedOption('FULL')
                    }}
                    className="w-full h-9 px-3 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white"
                  >
                    <option value="">Select a pricing plan…</option>
                    {plans.map(p => <option key={p.id} value={p.id}>{p.title} ({p.plan_type})</option>)}
                  </select>
                )}
                {!loadingPlans && plansError && <p className="text-[11px] text-[#d51520] font-body mt-1">Couldn&apos;t load pricing plans: {plansError}</p>}
                {!loadingPlans && !plansError && plans.length === 0 && programId && <p className="text-[11px] text-text-mute font-body mt-1">No active pricing plans for this programme. Add one on the programme&apos;s Pricing tab.</p>}
              </div>

              {/* Currency breakdown */}
              {selectedPlan && (
                <div>
                  <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Currency &amp; Price</label>
                  {loadingBreakdowns ? <div className="h-9 bg-[#f3f4f6] rounded-6 animate-pulse" /> : (
                    <select
                      value={selectedBreakdown?.id ?? ''}
                      onChange={e => { setSelectedBreakdown(breakdowns.find(b => String(b.id) === e.target.value) ?? null); setSelectedOption('FULL') }}
                      className="w-full h-9 px-3 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white"
                    >
                      <option value="">Select currency…</option>
                      {breakdowns.map(b => <option key={b.id} value={b.id}>{b.currency} — {priceLabel(b.currency, b.final_price ?? b.base_price ?? 0)}</option>)}
                    </select>
                  )}
                </div>
              )}

              {/* Payment option */}
              {selectedBreakdown && (
                <div>
                  <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Payment Option</label>
                  {loadingOptions ? <div className="h-9 bg-[#f3f4f6] rounded-6 animate-pulse" /> : (
                    <select
                      value={selectedOption === 'FULL' ? 'FULL' : typeof selectedOption === 'object' ? String((selectedOption as PaymentOption).id) : ''}
                      onChange={e => {
                        if (e.target.value === 'FULL') { setSelectedOption('FULL'); return }
                        setSelectedOption(options.find(o => String(o.id) === e.target.value) ?? 'FULL')
                      }}
                      className="w-full h-9 px-3 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white"
                    >
                      <option value="FULL">Full Payment (no installment)</option>
                      {options.map(o => <option key={o.id} value={o.id}>{optionLabel(o)}</option>)}
                    </select>
                  )}
                </div>
              )}

              {submitError && (
                <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body bg-[#fef2f2] border border-[#fecdca] rounded-8 px-3 py-2">
                  <AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {submitError}
                </p>
              )}
            </>
          )}
        </div>

        {!submitSuccess && (
          <div className="px-6 py-4 border-t border-[#f3f4f6] flex justify-between gap-2">
            {step === 'user' ? (
              <>
                <button onClick={onClose} className="h-9 px-4 border border-border-def text-[#374151] text-[13px] font-semibold font-display rounded-8 hover:bg-bg-hover">Cancel</button>
                <button
                  onClick={() => { if (canProceedToStep2) setStep('plan') }}
                  disabled={!canProceedToStep2}
                  className="h-9 px-5 bg-[#d51520] hover:bg-brix-red-hover text-white text-[13px] font-semibold font-display rounded-8 disabled:opacity-40 transition-colors"
                >
                  Next: Pricing →
                </button>
              </>
            ) : (
              <>
                <button onClick={() => setStep('user')} className="h-9 px-4 border border-border-def text-[#374151] text-[13px] font-semibold font-display rounded-8 hover:bg-bg-hover">← Back</button>
                <button
                  onClick={handleSubmit}
                  disabled={!canSubmit || submitting}
                  className="h-9 px-5 bg-[#d51520] hover:bg-brix-red-hover text-white text-[13px] font-semibold font-display rounded-8 disabled:opacity-40 flex items-center gap-1.5 transition-colors"
                >
                  {submitting && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
                  Create Enrollment
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Tab: Payments ─────────────────────────────────────────────────────────────
export interface PaymentOverviewStudent {
  user_id?: number; userId?: number
  member_id?: number; memberId?: number
  enrollment_id?: number; enrollmentId?: number
  plan_id?: number; planId?: number; enrollment_payment_plan_id?: number
  name?: string; email?: string
  enrollment_status?: string
  payment_mode?: string; paymentMode?: string
  currency?: string
  ought_to_pay?: number
  amount_paid?: number; amountPaid?: number
  outstanding_amount?: number
  amount_outstanding?: number; amountOutstanding?: number
  status?: string
  plan_status?: string; planStatus?: string
  next_due_date?: string; nextDueDate?: string
  access_grace_extended_until?: string
  grace_end_date?: string; graceEndDate?: string
  access_status?: string
}

export interface PaymentTotals {
  students?: number
  expected?: number
  collected?: number
  outstanding?: number
  counts_by_status?: { PENDING?: number; PARTIAL?: number; PAID?: number }
}

export interface PaymentOverview {
  cohort_id?: number
  cohort_title?: string
  totals?: PaymentTotals
  students?: PaymentOverviewStudent[]
  // Legacy flat-field fallbacks
  total_enrolled?: number; totalEnrolled?: number
  total_revenue?: number; totalRevenue?: number
  total_outstanding?: number; totalOutstanding?: number
  enrollments?: PaymentOverviewStudent[]
}

export function fmt(n: number) {
  return `₦${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export const PAY_STATUS: Record<string, string> = {
  PAID:      'bg-status-success-bg text-[#027a48]',
  PARTIAL:   'bg-status-warning-bg text-icon-gold',
  PENDING:   'bg-status-info-bg text-[#0369a1]',
  ACTIVE:    'bg-status-success-bg text-[#027a48]',
  COMPLETED: 'bg-[#f3f4f6] text-[#4b5563]',
  SUSPENDED: 'bg-amber-50 text-amber-700',
  DEFAULTED: 'bg-[#fef2f2] text-[#d51520]',
  FAILED:    'bg-[#fef2f2] text-[#d51520]',
}

// ── Payment student sidebar ────────────────────────────────────────────────────
export function PaymentStudentSidebar({
  student, cohortId, onClose, onGraceSuccess,
}: { student: PaymentOverviewStudent; cohortId: string; onClose: () => void; onGraceSuccess?: () => void }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [userDetail, setUserDetail]   = useState<any>(null)
  const [loadingUser, setLoadingUser] = useState(false)
  const [toggling, setToggling]       = useState(false)
  const [confirm, setConfirm]         = useState(false)
  const [actionError, setActionError] = useState('')

  // Grace extension state
  const [showGrace,    setShowGrace]    = useState(false)
  const [graceDate,    setGraceDate]    = useState('')
  const [graceReason,  setGraceReason]  = useState('')
  const [graceSaving,  setGraceSaving]  = useState(false)
  const [graceError,   setGraceError]   = useState('')
  const [graceSuccess, setGraceSuccess] = useState(false)

  // Plan detail state — resolved from student prop or by user_id lookup
  const [planDetail,     setPlanDetail]     = useState<EnrollmentPlan | null>(null)
  const [loadingPlan,    setLoadingPlan]    = useState(false)
  const [resolvedPlanId, setResolvedPlanId] = useState<number | null>(
    student.plan_id ?? student.planId ?? student.enrollment_payment_plan_id ?? null
  )
  const planId = resolvedPlanId

  // Adjust price state
  const [showAdjust,    setShowAdjust]    = useState(false)
  const [adjType,       setAdjType]       = useState('SCHOLARSHIP')
  const [adjAmount,     setAdjAmount]     = useState('')
  const [adjReason,     setAdjReason]     = useState('')
  const [adjSaving,     setAdjSaving]     = useState(false)
  const [adjError,      setAdjError]      = useState('')
  const [adjSuccess,    setAdjSuccess]    = useState(false)

  // Record payment state
  const [showPayment,   setShowPayment]   = useState(false)
  const [payAmount,     setPayAmount]     = useState('')
  const [payMethod,     setPayMethod]     = useState('BANK_TRANSFER')
  const [payReference,  setPayReference]  = useState('')
  const [payCollectedAt,setPayCollectedAt]= useState('')
  const [payNote,       setPayNote]       = useState('')
  const [payConfirm,    setPayConfirm]    = useState(false)
  const [paySaving,     setPaySaving]     = useState(false)
  const [payError,      setPayError]      = useState('')
  const [paySuccess,    setPaySuccess]    = useState(false)
  const [accessGranted, setAccessGranted] = useState(false)

  const uid            = student.user_id ?? student.userId
  const enrollmentId   = student.enrollment_id ?? student.enrollmentId
  // member_id from the payment overview may be absent — resolve from the cohort members list
  const [resolvedMemberId, setResolvedMemberId] = useState<number | string | null>(
    student.member_id ?? student.memberId ?? null
  )
  // Only use enrollment_id as fallback — NEVER user_id, it's not the cohort member record ID
  const memberId = resolvedMemberId ?? student.enrollment_id ?? student.enrollmentId ?? null

  useEffect(() => {
    setLoadingUser(true)
    // Fetch user detail and cohort member record in parallel
    Promise.allSettled([
      uid ? apiClient.get(`/admin/users/${uid}`) : Promise.resolve(null),
      apiClient.get(`/admin/cohorts/${cohortId}/members?${uid ? `user_id=${uid}&` : ''}size=100`),
    ]).then(([userRes, membersRes]) => {
      if (userRes.status === 'fulfilled' && userRes.value) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const raw = unwrap<any>(userRes.value.data)
        setUserDetail(raw?.user ?? raw)
      }
      if (membersRes.status === 'fulfilled') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const raw = unwrap<any>(membersRes.value.data)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const members: any[] = Array.isArray(raw?.members) ? raw.members
          : Array.isArray(raw?.content) ? raw.content
          : Array.isArray(raw)          ? raw
          : []
        // Match by user ID, enrollment ID, or email (most reliable cross-reference)
        const studentEmail = student.email?.toLowerCase()
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const match = members.find((m: any) => {
          if (uid && String(m.user?.id ?? m.user_id ?? m.userId) === String(uid)) return true
          if (enrollmentId && String(m.enrollment_id ?? m.enrollmentId) === String(enrollmentId)) return true
          if (studentEmail && (m.user?.email ?? m.email ?? '').toLowerCase() === studentEmail) return true
          return false
        })
        if (match?.id) setResolvedMemberId(match.id)
      }
    }).finally(() => setLoadingUser(false))
  }, [uid, enrollmentId, cohortId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Resolve plan ID if not in student data
  useEffect(() => {
    if (resolvedPlanId || !uid) return
    apiClient.get(`/admin/enrollment-payment-plans?user_id=${uid}&size=5`)
      .then(r => {
        const d = unwrap<{ enrollment_payment_plans?: { id?: number }[]; plans?: { id?: number }[] }>(r.data)
        const plans = d?.enrollment_payment_plans ?? d?.plans ?? []
        if (plans.length > 0) setResolvedPlanId(plans[0].id ?? null)
      })
      .catch(() => {})
  }, [uid, resolvedPlanId])  // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch plan detail
  useEffect(() => {
    if (!planId) return
    setLoadingPlan(true)
    apiClient.get(`/admin/enrollment-payment-plans/${planId}`)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then(r => { const d = unwrap<any>(r.data); setPlanDetail(d?.plan ?? d) })
      .catch(() => setPlanDetail(null))
      .finally(() => setLoadingPlan(false))
  }, [planId])

  function refetchPlan() {
    if (!planId) return
    apiClient.get(`/admin/enrollment-payment-plans/${planId}`)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then(r => { const d = unwrap<any>(r.data); setPlanDetail(d?.plan ?? d) })
      .catch(() => {})
  }

  async function handleAdjustPrice() {
    if (!planId || !adjAmount) { setAdjError('Amount is required.'); return }
    const outstanding = planDetail?.outstanding_amount ?? 0
    const amt = parseFloat(adjAmount)
    if (isNaN(amt) || amt <= 0) { setAdjError('Enter a valid positive amount.'); return }
    if (outstanding > 0 && amt > outstanding) { setAdjError(`Amount cannot exceed outstanding balance (${fmt(outstanding)}).`); return }
    setAdjSaving(true); setAdjError('')
    try {
      await apiClient.post(`/admin/enrollment-payment-plans/${planId}/price-adjustments`, {
        type: adjType, amount: amt, reason: adjReason || adjType,
      })
      setAdjSuccess(true); setShowAdjust(false)
      setAdjAmount(''); setAdjReason(''); setAdjType('SCHOLARSHIP')
      refetchPlan()
    } catch (e) { setAdjError(getApiError(e)) }
    finally { setAdjSaving(false) }
  }

  async function handleRecordPayment() {
    if (!planId || !payAmount) { setPayError('Amount is required.'); return }
    const amt = parseFloat(payAmount)
    if (isNaN(amt) || amt <= 0) { setPayError('Enter a valid positive amount.'); return }
    if (!payNote.trim()) { setPayError('Add a note for this payment.'); return }
    setPaySaving(true); setPayError('')
    try {
      const body: Record<string, unknown> = {
        amount: amt,
        currency: planDetail?.currency ?? student.currency ?? 'NGN',
        // The API validates `method` (it rejects the request when only payment_method is sent).
        method: payMethod,
        payment_method: payMethod,
        // The API requires a non-blank note.
        note: payNote.trim(),
      }
      if (payReference.trim()) body.reference = payReference.trim()
      if (payCollectedAt) body.collected_at = new Date(payCollectedAt).toISOString()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const res = await apiClient.post(`/admin/enrollment-payment-plans/${planId}/manual-payments`, body)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const d = unwrap<any>(res.data)
      setPaySuccess(true); setShowPayment(false); setPayConfirm(false)
      setPayAmount(''); setPayMethod('BANK_TRANSFER'); setPayReference('')
      setPayCollectedAt(''); setPayNote('')
      if (d?.enrollment_activated === true || d?.payment?.enrollment_activated === true) {
        setAccessGranted(true)
      }
      refetchPlan()
      onGraceSuccess?.()
    } catch (e) { setPayError(getApiError(e)) }
    finally { setPaySaving(false) }
  }

  const accountActive: boolean = userDetail
    ? (userDetail.status === 1 || userDetail.status === '1' || userDetail.status === 'ACTIVE')
    : true

  async function toggleAccount() {
    if (!uid) return
    const newStatus = accountActive ? 0 : 1
    setToggling(true); setActionError(''); setConfirm(false)
    try {
      await apiClient.patch(`/admin/users/${uid}`, { status: newStatus })
      setUserDetail((prev: Record<string, unknown>) => prev ? { ...prev, status: newStatus } : prev)
    } catch (err) { setActionError(getApiError(err)) } finally { setToggling(false) }
  }

  async function handleGraceExtension() {
    if (!graceDate) { setGraceError('Please select a new deadline date.'); return }
    if (!memberId)  { setGraceError('Could not resolve cohort member record — try refreshing the page.'); return }
    // Calculate additional_days from today (or next_due_date) to chosen date
    const today      = new Date(); today.setHours(0, 0, 0, 0)
    const targetDate = new Date(graceDate)
    const additionalDays = Math.ceil((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    if (additionalDays <= 0) { setGraceError('New date must be in the future.'); return }
    setGraceSaving(true); setGraceError('')
    try {
      await apiClient.post(
        `/admin/cohorts/${cohortId}/members/${memberId}/payment-grace-extension`,
        { additional_days: additionalDays, reason: graceReason || 'Grace period extended by admin' }
      )
      setGraceSuccess(true)
      setShowGrace(false)
      setGraceDate(''); setGraceReason('')
      onGraceSuccess?.()

    } catch (e) { setGraceError(getApiError(e)) } finally { setGraceSaving(false) }
  }

  const payStatus    = student.status ?? student.plan_status ?? student.planStatus ?? null
  const outstanding  = student.outstanding_amount ?? student.amount_outstanding ?? student.amountOutstanding ?? 0
  const nextDue      = student.next_due_date ?? student.nextDueDate

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/20" onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-[400px] z-50 bg-white shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-[#f3f4f6]">
          <h2 className="text-[15px] font-bold text-text-pri font-display">Student Payment</h2>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-[#f3f4f6]">
            <Cancel01Icon size={15} color="#4b5563" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 flex flex-col gap-5 [&>*]:shrink-0">
          {/* Student identity */}
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-[#f3f4f6] flex items-center justify-center shrink-0">
              <span className="text-[14px] font-bold text-[#374151] font-display">
                {(student.name ?? student.email ?? '?').slice(0, 2).toUpperCase()}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-bold text-text-pri font-display truncate">{student.name ?? '—'}</p>
              <p className="text-[12px] text-[#4b5563] font-body truncate">{student.email ?? '—'}</p>
            </div>
            {/* Account status chip — loaded async */}
            {!loadingUser && userDetail && (
              <span className={`ml-auto shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold font-display ${
                accountActive ? 'bg-status-success-bg text-[#027a48]' : 'bg-[#fef2f2] text-[#d51520]'
              }`}>
                {accountActive ? 'Active' : 'Suspended'}
              </span>
            )}
          </div>

          {/* Payment details */}
          <div className="rounded-10 border border-[#f3f4f6] overflow-hidden">
            <div className="px-4 py-2.5 bg-bg-hover border-b border-[#f3f4f6]">
              <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-text-sec font-display">Payment Details</p>
            </div>
            {[
              { label: 'Payment Status',   value: payStatus
                  ? <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display ${PAY_STATUS[payStatus.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#4b5563]'}`}>{payStatus}</span>
                  : <span className="text-[#d1d5db]">—</span> },
              { label: 'Enrollment Status', value: student.enrollment_status
                  ? <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display bg-[#eff6ff] text-[#1d4ed8]">{student.enrollment_status}</span>
                  : <span className="text-[#d1d5db]">—</span> },
              { label: 'Payment Mode',     value: (student.payment_mode ?? student.paymentMode ?? 'FULL').replace(/_/g, ' ') },
              { label: 'Amount Paid',      value: <span className="font-semibold text-[#027a48]">{fmt(student.amount_paid ?? student.amountPaid ?? 0)}</span> },
              { label: 'Outstanding',      value: <span className={`font-semibold ${outstanding > 0 ? 'text-[#d51520]' : 'text-text-mute'}`}>{fmt(outstanding)}</span> },
              { label: 'Next Due Date',    value: nextDue ? new Date(nextDue).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—' },
              ...((student.access_grace_extended_until) ? [{ label: 'Grace Extended Until', value: <span className="font-semibold text-icon-gold">{new Date(student.access_grace_extended_until).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}</span> }] : []),
              ...((student.access_status) ? [{ label: 'Access Status', value: <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display bg-status-warning-bg text-icon-gold">{student.access_status.replace(/_/g, ' ')}</span> }] : []),
              { label: 'Currency',         value: student.currency ?? '—' },
            ].map(({ label, value }, i, arr) => (
              <div key={label} className={`flex items-center justify-between px-4 py-3 ${i < arr.length - 1 ? 'border-b border-[#f3f4f6]' : ''}`}>
                <span className="text-[12px] text-text-sec font-body">{label}</span>
                <span className="text-[13px] font-medium text-text-pri font-body text-right">{value}</span>
              </div>
            ))}
          </div>

          {actionError && (
            <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body">
              <AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {actionError}
            </p>
          )}

          {/* Access granted banner */}
          {accessGranted && (
            <div className="rounded-10 border border-[#bbf7d0] bg-status-success-bg p-4 flex items-start gap-3">
              <CheckmarkCircle01Icon size={16} color="#027a48" strokeWidth={1.5} className="shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-[#027a48] font-display">Access granted</p>
                <p className="text-[12px] text-[#065f46] font-body mt-0.5">Payment threshold met — the student&apos;s cohort access has been automatically activated.</p>
              </div>
            </div>
          )}

          {/* Payment recorded success */}
          {paySuccess && !accessGranted && (
            <div className="rounded-10 border border-[#bbf7d0] bg-status-success-bg p-4 flex items-start gap-3">
              <CheckmarkCircle01Icon size={16} color="#027a48" strokeWidth={1.5} className="shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-[#027a48] font-display">Payment recorded</p>
                <p className="text-[12px] text-[#065f46] font-body mt-0.5">The manual payment has been saved to the student&apos;s plan.</p>
              </div>
            </div>
          )}

          {/* Price adjustment success */}
          {adjSuccess && (
            <div className="rounded-10 border border-[#bbf7d0] bg-status-success-bg p-4 flex items-start gap-3">
              <CheckmarkCircle01Icon size={16} color="#027a48" strokeWidth={1.5} className="shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-[#027a48] font-display">Price adjusted</p>
                <p className="text-[12px] text-[#065f46] font-body mt-0.5">The student&apos;s outstanding balance has been updated.</p>
              </div>
            </div>
          )}

          {/* Enrollment plan detail */}
          {planId && (
            <div className="rounded-10 border border-[#f3f4f6] overflow-hidden">
              <div className="px-4 py-2.5 bg-bg-hover border-b border-[#f3f4f6]">
                <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-text-sec font-display">Enrollment Plan</p>
              </div>
              {loadingPlan ? (
                <div className="p-4 flex items-center gap-2">
                  <Loading01Icon size={13} className="animate-spin text-text-mute" strokeWidth={1.5} />
                  <span className="text-[12px] text-text-mute font-body">Loading plan…</span>
                </div>
              ) : planDetail ? (
                <>
                  {[
                    { label: 'Mode',        value: (planDetail.payment_mode ?? 'FULL').replace(/_/g, ' ') },
                    { label: 'Currency',    value: planDetail.currency ?? student.currency ?? '—' },
                    { label: 'Total',       value: planDetail.total_amount != null ? fmt(planDetail.total_amount) : '—' },
                    { label: 'Paid',        value: <span className="font-semibold text-[#027a48]">{fmt(planDetail.amount_paid ?? 0)}</span> },
                    { label: 'Outstanding', value: <span className={`font-semibold ${(planDetail.outstanding_amount ?? 0) > 0 ? 'text-[#d51520]' : 'text-text-mute'}`}>{fmt(planDetail.outstanding_amount ?? 0)}</span> },
                    ...(planDetail.status ? [{ label: 'Plan Status', value: <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display ${PAY_STATUS[planDetail.status.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#4b5563]'}`}>{planDetail.status}</span> }] : []),
                    ...(planDetail.access_status ? [{ label: 'Access Status', value: <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display bg-status-warning-bg text-icon-gold">{planDetail.access_status.replace(/_/g, ' ')}</span> }] : []),
                  ].map(({ label, value }, i, arr) => (
                    <div key={label} className={`flex items-center justify-between px-4 py-2.5 ${i < arr.length - 1 ? 'border-b border-[#f3f4f6]' : ''}`}>
                      <span className="text-[12px] text-text-sec font-body">{label}</span>
                      <span className="text-[12px] font-medium text-text-pri font-body text-right">{value}</span>
                    </div>
                  ))}
                  {/* Installments */}
                  {(planDetail.installments ?? []).length > 0 && (
                    <div className="border-t border-[#f3f4f6]">
                      <p className="px-4 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-text-mute font-display">Installments</p>
                      {planDetail.installments!.map((inst, i) => (
                        <div key={inst.id} className={`flex items-center justify-between px-4 py-2 ${i < planDetail.installments!.length - 1 ? 'border-b border-[#f3f4f6]' : ''}`}>
                          <div>
                            <span className="text-[12px] font-medium text-[#374151] font-body">#{inst.installment_number ?? i + 1}</span>
                            {inst.due_date && <span className="text-[11px] text-text-mute font-body ml-2">{new Date(inst.due_date).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[12px] font-semibold text-text-pri font-body">{fmt(inst.amount ?? inst.due_amount ?? 0)}</span>
                            <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold font-display ${PAY_STATUS[inst.status?.toUpperCase() ?? ''] ?? 'bg-[#f3f4f6] text-[#4b5563]'}`}>{inst.status ?? '—'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* Recent payments */}
                  {(planDetail.payments ?? []).length > 0 && (
                    <div className="border-t border-[#f3f4f6]">
                      <p className="px-4 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-text-mute font-display">Payments Recorded</p>
                      {planDetail.payments!.slice(0, 5).map((p, i) => (
                        <div key={p.id} className={`flex items-center justify-between px-4 py-2 ${i < Math.min(planDetail.payments!.length, 5) - 1 ? 'border-b border-[#f3f4f6]' : ''}`}>
                          <div>
                            <span className="text-[12px] font-medium text-[#374151] font-body">{(p.payment_method ?? p.method ?? 'MANUAL').replace(/_/g, ' ')}</span>
                            {(p.collected_at ?? p.created_at) && <span className="text-[11px] text-text-mute font-body ml-2">{new Date((p.collected_at ?? p.created_at)!).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                          </div>
                          <span className="text-[12px] font-semibold text-[#027a48] font-body">{fmt(p.amount ?? 0)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* Adjustments */}
                  {(planDetail.price_adjustments ?? []).length > 0 && (
                    <div className="border-t border-[#f3f4f6]">
                      <p className="px-4 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-text-mute font-display">Price Adjustments</p>
                      {planDetail.price_adjustments!.map((a, i) => (
                        <div key={a.id} className={`flex items-center justify-between px-4 py-2 ${i < planDetail.price_adjustments!.length - 1 ? 'border-b border-[#f3f4f6]' : ''}`}>
                          <div>
                            <span className="text-[12px] font-medium text-[#374151] font-body">{(a.type ?? '—').replace(/_/g, ' ')}</span>
                            {a.reason && <p className="text-[11px] text-text-mute font-body mt-0.5 max-w-[180px] truncate">{a.reason}</p>}
                          </div>
                          <span className="text-[12px] font-semibold text-icon-gold font-body">−{fmt(a.amount ?? 0)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="px-4 py-3 text-[12px] text-text-mute font-body">Plan details unavailable.</p>
              )}
            </div>
          )}

          {/* Adjust price form */}
          {showAdjust && planId && (
            <div className="rounded-10 border border-[#fde68a] bg-status-warning-bg p-4 flex flex-col gap-3">
              <p className="text-[13px] font-semibold text-icon-gold font-display">Adjust Price</p>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Adjustment Type</label>
                <select value={adjType} onChange={e => setAdjType(e.target.value)}
                  className="h-9 px-3 border border-[#fde68a] rounded-6 text-[13px] font-body bg-white focus:outline-hidden focus:border-icon-gold">
                  {['SCHOLARSHIP','DISCOUNT','WAIVER','CORRECTION'].map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Amount to reduce (₦)</label>
                <input type="number" value={adjAmount} onChange={e => { setAdjAmount(e.target.value); setAdjError('') }}
                  placeholder="0.00" min={0}
                  className="h-9 px-3 border border-[#fde68a] rounded-6 text-[13px] font-body bg-white focus:outline-hidden focus:border-icon-gold placeholder:text-text-mute" />
                {(planDetail?.outstanding_amount ?? 0) > 0 && (
                  <p className="text-[11px] text-text-mute font-body">Outstanding: {fmt(planDetail!.outstanding_amount!)}</p>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Reason <span className="text-text-mute font-normal">(optional)</span></label>
                <input type="text" value={adjReason} onChange={e => setAdjReason(e.target.value)}
                  placeholder="e.g. Scholarship approved by board"
                  className="h-9 px-3 border border-[#fde68a] rounded-6 text-[13px] font-body bg-white focus:outline-hidden focus:border-icon-gold placeholder:text-text-mute" />
              </div>
              {adjError && <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body"><AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {adjError}</p>}
              <div className="flex gap-2">
                <button onClick={() => { setShowAdjust(false); setAdjAmount(''); setAdjReason(''); setAdjError('') }}
                  className="flex-1 h-9 rounded-8 border border-border-def text-[12px] font-medium font-body hover:bg-white transition-colors">Cancel</button>
                <button onClick={handleAdjustPrice} disabled={adjSaving || !adjAmount}
                  className="flex-1 h-9 rounded-8 bg-icon-gold text-[12px] font-semibold text-white font-display hover:bg-[#b45309] disabled:opacity-60 flex items-center justify-center gap-1.5 transition-colors">
                  {adjSaving && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
                  Apply Adjustment
                </button>
              </div>
            </div>
          )}

          {/* Record payment form */}
          {showPayment && planId && (
            <div className="rounded-10 border border-[#bbf7d0] bg-[#f0fdf4] p-4 flex flex-col gap-3">
              <p className="text-[13px] font-semibold text-[#027a48] font-display">Record Manual Payment</p>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Amount (₦)</label>
                <input type="number" value={payAmount} onChange={e => { setPayAmount(e.target.value); setPayError('') }}
                  placeholder="0.00" min={0}
                  className="h-9 px-3 border border-[#bbf7d0] rounded-6 text-[13px] font-body bg-white focus:outline-hidden focus:border-[#027a48] placeholder:text-text-mute" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Currency</label>
                <input readOnly value={planDetail?.currency ?? student.currency ?? 'NGN'}
                  className="h-9 px-3 border border-[#bbf7d0] rounded-6 text-[13px] font-body bg-[#f3f4f6] text-text-sec" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Payment Method</label>
                <select value={payMethod} onChange={e => setPayMethod(e.target.value)}
                  className="h-9 px-3 border border-[#bbf7d0] rounded-6 text-[13px] font-body bg-white focus:outline-hidden focus:border-[#027a48]">
                  {['BANK_TRANSFER','CASH','POS','CHEQUE','ONLINE','OTHER'].map(m => <option key={m} value={m}>{m.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Reference / Receipt No. <span className="text-text-mute font-normal">(optional)</span></label>
                <input type="text" value={payReference} onChange={e => setPayReference(e.target.value)}
                  placeholder="e.g. TXN-20241014-001"
                  className="h-9 px-3 border border-[#bbf7d0] rounded-6 text-[13px] font-body bg-white focus:outline-hidden focus:border-[#027a48] placeholder:text-text-mute" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Date Collected <span className="text-text-mute font-normal">(optional)</span></label>
                <input type="datetime-local" value={payCollectedAt} onChange={e => setPayCollectedAt(e.target.value)}
                  className="h-9 px-3 border border-[#bbf7d0] rounded-6 text-[13px] font-body bg-white focus:outline-hidden focus:border-[#027a48]" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Note</label>
                <input type="text" value={payNote} onChange={e => setPayNote(e.target.value)}
                  placeholder="e.g. Transfer from student's GTBank account"
                  className="h-9 px-3 border border-[#bbf7d0] rounded-6 text-[13px] font-body bg-white focus:outline-hidden focus:border-[#027a48] placeholder:text-text-mute" />
              </div>
              <label className="flex items-start gap-2 cursor-pointer">
                <input type="checkbox" checked={payConfirm} onChange={e => setPayConfirm(e.target.checked)}
                  className="mt-0.5 accent-[#027a48]" />
                <span className="text-[12px] text-[#374151] font-body leading-relaxed">I confirm this payment was received from the student and the amount is correct.</span>
              </label>
              {payError && <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body"><AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {payError}</p>}
              <div className="flex gap-2">
                <button onClick={() => { setShowPayment(false); setPayAmount(''); setPayMethod('BANK_TRANSFER'); setPayReference(''); setPayCollectedAt(''); setPayNote(''); setPayConfirm(false); setPayError('') }}
                  className="flex-1 h-9 rounded-8 border border-border-def text-[12px] font-medium font-body hover:bg-white transition-colors">Cancel</button>
                <button onClick={handleRecordPayment} disabled={paySaving || !payAmount || !payConfirm}
                  className="flex-1 h-9 rounded-8 bg-[#027a48] text-[12px] font-semibold text-white font-display hover:bg-[#065f46] disabled:opacity-60 flex items-center justify-center gap-1.5 transition-colors">
                  {paySaving && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
                  Record Payment
                </button>
              </div>
            </div>
          )}

          {/* Grace extension success */}
          {graceSuccess && (
            <div className="rounded-10 border border-[#bbf7d0] bg-status-success-bg p-4 flex items-start gap-3">
              <CheckmarkCircle01Icon size={16} color="#027a48" strokeWidth={1.5} className="shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-[#027a48] font-display">Grace period extended</p>
                <p className="text-[12px] text-[#065f46] font-body mt-0.5">The student&apos;s deadline has been updated and access restored if previously locked.</p>
              </div>
            </div>
          )}

          {/* Grace extension form */}
          {showGrace && (
            <div className="rounded-10 border border-[#bae6fd] bg-status-info-bg p-4 flex flex-col gap-3">
              <p className="text-[13px] font-semibold text-[#0369a1] font-display">Extend Grace Period</p>
              {nextDue && (
                <p className="text-[11px] text-[#0369a1] font-body">
                  Current deadline: <span className="font-semibold">{new Date(nextDue).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                </p>
              )}
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">New deadline date</label>
                <input
                  type="date"
                  value={graceDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={e => { setGraceDate(e.target.value); setGraceError('') }}
                  className="h-9 px-3 border border-[#bae6fd] rounded-6 text-[13px] font-body text-text-pri bg-white focus:outline-hidden focus:border-[#0369a1]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Reason <span className="text-text-mute font-normal">(optional)</span></label>
                <input
                  type="text"
                  value={graceReason}
                  onChange={e => setGraceReason(e.target.value)}
                  placeholder="e.g. Approved by finance team"
                  className="h-9 px-3 border border-[#bae6fd] rounded-6 text-[13px] font-body text-text-pri bg-white focus:outline-hidden focus:border-[#0369a1] placeholder:text-text-mute"
                />
              </div>
              {graceError && (
                <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body">
                  <AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {graceError}
                </p>
              )}
              <div className="flex gap-2">
                <button onClick={() => { setShowGrace(false); setGraceDate(''); setGraceReason(''); setGraceError('') }}
                  className="flex-1 h-9 rounded-8 border border-border-def text-[12px] font-medium font-body hover:bg-white transition-colors">
                  Cancel
                </button>
                <button onClick={handleGraceExtension} disabled={graceSaving}
                  className="flex-1 h-9 rounded-8 bg-[#0369a1] text-[12px] font-semibold text-white font-display hover:bg-[#075985] disabled:opacity-60 flex items-center justify-center gap-1.5 transition-colors">
                  {graceSaving && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
                  Confirm Extension
                </button>
              </div>
            </div>
          )}

          {/* Confirm suspend/reactivate */}
          {confirm && (
            <div className={`rounded-10 border p-4 flex flex-col gap-3 ${accountActive ? 'border-[#fecdca] bg-[#fef2f2]' : 'border-[#bbf7d0] bg-status-success-bg'}`}>
              <p className="text-[13px] font-semibold text-text-pri font-display">
                {accountActive ? `Suspend ${student.name ?? 'this student'}?` : `Reactivate ${student.name ?? 'this student'}?`}
              </p>
              <p className="text-[12px] text-[#4b5563] font-body leading-relaxed">
                {accountActive
                  ? 'They will lose access to the portal immediately. You can reactivate them once their payment is settled.'
                  : 'Their account will be restored and they can log in again.'}
              </p>
              <div className="flex gap-2">
                <button onClick={() => setConfirm(false)}
                  className="flex-1 h-9 rounded-8 border border-border-def text-[12px] font-medium font-body hover:bg-white transition-colors">
                  Cancel
                </button>
                <button onClick={toggleAccount} disabled={toggling}
                  className={`flex-1 h-9 rounded-8 text-[12px] font-semibold text-white font-display disabled:opacity-60 flex items-center justify-center gap-1.5 transition-colors ${
                    accountActive ? 'bg-[#d51520] hover:bg-brix-red-hover' : 'bg-[#027a48] hover:bg-[#065f46]'
                  }`}>
                  {toggling && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
                  {accountActive ? 'Yes, Suspend' : 'Yes, Reactivate'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer — only show if we have the user's account details */}
        {!loadingUser && uid && !confirm && !showGrace && !showAdjust && !showPayment && (
          <div className="px-5 py-4 border-t border-[#f3f4f6] flex flex-col gap-2">
            {/* Record Payment */}
            {planId && (
              <button
                onClick={() => { setShowPayment(true); setPaySuccess(false); setAccessGranted(false); setPayError('') }}
                className="w-full h-10 rounded-8 text-[13px] font-semibold font-display flex items-center justify-center gap-2 transition-colors border border-[#bbf7d0] bg-[#f0fdf4] text-[#027a48] hover:bg-[#dcfce7]"
              >
                <Payment01Icon size={15} strokeWidth={1.5} /> Record Manual Payment
              </button>
            )}
            {/* Adjust Price */}
            {planId && (
              <button
                onClick={() => { setShowAdjust(true); setAdjSuccess(false); setAdjError('') }}
                className="w-full h-10 rounded-8 text-[13px] font-semibold font-display flex items-center justify-center gap-2 transition-colors border border-[#fde68a] bg-status-warning-bg text-icon-gold hover:bg-[#fef3c7]"
              >
                <PencilEdit01Icon size={15} strokeWidth={1.5} /> Adjust Price
              </button>
            )}
            {/* Extend grace period */}
            <button
              onClick={() => { setShowGrace(true); setGraceSuccess(false); setGraceError('') }}
              className="w-full h-10 rounded-8 text-[13px] font-semibold font-display flex items-center justify-center gap-2 transition-colors border border-[#bae6fd] bg-status-info-bg text-[#0369a1] hover:bg-[#e0f2fe]"
            >
              <Time01Icon size={15} strokeWidth={1.5} /> Extend Grace Period
            </button>
            {/* Suspend / Reactivate */}
            <button
              onClick={() => setConfirm(true)}
              className={`w-full h-10 rounded-8 text-[13px] font-semibold font-display flex items-center justify-center gap-2 transition-colors ${
                accountActive
                  ? 'border border-[#fecdca] bg-[#fef2f2] text-[#d51520] hover:bg-[#fee2e2]'
                  : 'border border-[#bbf7d0] bg-status-success-bg text-[#027a48] hover:bg-icon-green-bg'
              }`}
            >
              {accountActive
                ? <><UserBlock01Icon size={15} strokeWidth={1.5} /> Suspend Account</>
                : <><CheckmarkCircle01Icon size={15} strokeWidth={1.5} /> Reactivate Account</>
              }
            </button>
          </div>
        )}
      </div>
    </>
  )
}

export function PaymentsTab({ cohortId, programId }: { cohortId: string; programId: number | null }) {
  const [overview, setOverview]           = useState<PaymentOverview | null>(null)
  const [loading,  setLoading]            = useState(true)
  const [error,    setError]              = useState<string | null>(null)
  const [refreshing, setRefreshing]       = useState(false)
  const [selected, setSelected]           = useState<PaymentOverviewStudent | null>(null)
  const [search,   setSearch]             = useState('')
  const [showEnroll, setShowEnroll]       = useState(false)

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true); else setLoading(true)
    setError(null)
    try {
      const res = await apiClient.get(`/admin/cohorts/${cohortId}/payment-overview`)
      const raw = res.data
      setOverview((raw?.data ?? raw) as PaymentOverview)
    } catch (e) { setError(getApiError(e)) } finally { setLoading(false); setRefreshing(false) }
  }, [cohortId])

  useEffect(() => { load() }, [load])

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <Loading01Icon size={22} className="animate-spin text-[#d51520]" strokeWidth={1.5} />
    </div>
  )

  if (error) return (
    <div className="m-6 flex items-center gap-3 bg-[#fef2f2] border border-[#fecdca] rounded-10 p-4">
      <AlertCircleIcon size={16} color="#d51520" strokeWidth={1.5} />
      <p className="text-[13px] text-[#d51520] font-body">{error}</p>
    </div>
  )

  if (!overview) return null

  const students         = overview.students ?? overview.enrollments ?? []
  const filteredStudents = students.filter(s => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (s.name ?? '').toLowerCase().includes(q) || (s.email ?? '').toLowerCase().includes(q)
  })
  const totals           = overview.totals
  const totalEnrolled    = totals?.students    ?? overview.total_enrolled    ?? overview.totalEnrolled    ?? students.length
  const totalExpected    = totals?.expected    ?? 0
  const totalRevenue     = totals?.collected   ?? overview.total_revenue     ?? overview.totalRevenue     ?? 0
  const totalOutstanding = totals?.outstanding ?? overview.total_outstanding ?? overview.totalOutstanding ?? 0

  return (
    <>
      <div className="px-6 py-5">
        {/* Summary stat row */}
        <div className="grid grid-cols-4 gap-4 mb-6">
          {[
            { label: 'Total Students',    value: String(totalEnrolled),    icon: <Invoice01Icon   size={18} color="#7c3aed" strokeWidth={1.5} />, tint: '#f5f3ff' },
            { label: 'Expected',          value: fmt(totalExpected),       icon: <Payment01Icon   size={18} color="#0369a1" strokeWidth={1.5} />, tint: '#f0f9ff' },
            { label: 'Collected',         value: fmt(totalRevenue),        icon: <Payment01Icon   size={18} color="#0d9488" strokeWidth={1.5} />, tint: '#f0fdfa' },
            { label: 'Outstanding',       value: fmt(totalOutstanding),    icon: <AlertCircleIcon size={18} color="#d97706" strokeWidth={1.5} />, tint: '#fffbeb' },
          ].map(({ label, value, icon, tint }) => (
            <div key={label} className="bg-white rounded-10 border border-[#eaecf0] shadow-xs p-4">
              <div className="flex items-start justify-between mb-3">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-text-mute font-display">{label}</p>
                <div className="w-8 h-8 rounded-8 flex items-center justify-center shrink-0" style={{ background: tint }}>
                  {icon}
                </div>
              </div>
              <p className="text-[22px] font-bold text-text-pri font-display leading-none">{value}</p>
            </div>
          ))}
        </div>

        {/* Student payment table */}
        <div className="bg-white rounded-10 border border-[#eaecf0] shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#f3f4f6] flex items-center gap-3">
            <p className="text-[13px] font-semibold text-text-pri font-display shrink-0">Per-Student Breakdown</p>
            <div className="relative flex-1 max-w-[240px]">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-mute" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607z" />
              </svg>
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by name or email…"
                className="w-full h-8 pl-8 pr-3 rounded-6 border border-border-def text-[12px] text-text-pri font-body outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]"
              />
            </div>
            <button
              onClick={() => load(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 h-8 px-3 border border-border-def rounded-6 text-[12px] font-body text-[#374151] hover:bg-bg-hover transition-colors disabled:opacity-60 shrink-0"
            >
              <RefreshIcon size={13} color="#4b5563" strokeWidth={1.5} className={refreshing ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              onClick={() => setShowEnroll(true)}
              className="ml-auto flex items-center gap-1.5 h-8 px-3 bg-[#d51520] hover:bg-brix-red-hover text-white rounded-6 text-[12px] font-semibold font-display shrink-0 transition-colors"
            >
              <UserAdd01Icon size={13} strokeWidth={2} /> Enroll Student
            </button>
          </div>
          {students.length === 0 ? (
            <div className="py-14 flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-10 bg-[#f3f4f6] flex items-center justify-center mb-3">
                <Payment01Icon size={22} color="#9ca3af" strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold text-[#374151] font-display mb-1">No payment data yet</p>
              <p className="text-[12px] text-text-mute font-body">Payment data will appear once students complete a payment.</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="bg-bg-hover">
                  {['Student', 'Payment Mode', 'Status', 'Paid', 'Outstanding', 'Next Due'].map(h => (
                    <th key={h} className={`px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#4b5563] font-display ${
                      h === 'Paid' || h === 'Outstanding' ? 'text-right' : 'text-left'
                    }`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s, i) => {
                  const status = s.status ?? s.plan_status ?? s.planStatus ?? '—'
                  const outstanding = s.outstanding_amount ?? s.amount_outstanding ?? s.amountOutstanding ?? 0
                  return (
                    <tr
                      key={i}
                      onClick={() => setSelected(s)}
                      className="border-b border-[#f3f4f6] transition-colors cursor-pointer hover:bg-[#fafafa]"
                    >
                      <td className="px-4 py-3.5">
                        <p className="text-[13px] font-semibold text-text-pri font-display">{s.name ?? '—'}</p>
                        {s.email && <p className="text-[11px] text-text-sec font-body mt-0.5">{s.email}</p>}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="text-[12px] text-[#374151] font-body">{(s.payment_mode ?? s.paymentMode ?? 'FULL').replace(/_/g, ' ')}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        {status !== '—'
                          ? <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display ${PAY_STATUS[status.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#4b5563]'}`}>{status}</span>
                          : <span className="text-[12px] text-[#d1d5db] font-body">—</span>}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span className="text-[13px] font-semibold text-text-pri font-display">{fmt(s.amount_paid ?? s.amountPaid ?? 0)}</span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span className={`text-[13px] font-semibold font-display ${outstanding > 0 ? 'text-[#d51520]' : 'text-text-mute'}`}>
                          {fmt(outstanding)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="text-[12px] text-text-sec font-body">
                          {(s.next_due_date ?? s.nextDueDate)
                            ? new Date((s.next_due_date ?? s.nextDueDate)!).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
                            : '—'}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {selected && (
        <PaymentStudentSidebar student={selected} cohortId={cohortId} onClose={() => setSelected(null)} onGraceSuccess={() => { setSelected(null); load(true) }} />
      )}
      {showEnroll && (
        <EnrollStudentModal
          cohortId={cohortId}
          programId={programId}
          onClose={() => setShowEnroll(false)}
          onSuccess={() => { setShowEnroll(false); load(true) }}
        />
      )}
    </>
  )
}
