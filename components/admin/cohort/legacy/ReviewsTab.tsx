'use client'

// Moved verbatim from app/(admin-portal)/admin/cohorts/[cohortId]/page.tsx (Thu 3 Dec 2026).
// Rebuilt tab by tab to the approved design; until then this file must keep its exact behaviour.

import { useState, useEffect } from 'react'
import { ArrowLeft01Icon, Loading01Icon, UserGroup02Icon, AlertCircleIcon, ArrowDown01Icon, ArrowRight01Icon, PencilEdit01Icon, Cancel01Icon, MessageQuestionIcon, Add01Icon, Delete01Icon, BarChartIcon } from 'hugeicons-react'
import { apiClient, unwrap, getApiError } from '@/lib/api-client'
import { Member, getInitials } from './shared'


// ── Tab: Reviews — form builder ────────────────────────────────────────────────
export interface AdminReviewForm {
  id: number
  title?: string
  description?: string
  form_stage?: string;   formStage?: string
  review_target?: string; reviewTarget?: string
  status?: string
  is_anonymous?: boolean
  allow_multiple_submissions?: boolean
  available_from?: string; availableFrom?: string
  available_until?: string; availableUntil?: string
  program_id?: number; programId?: number
  cohort_id?: number;  cohortId?: number
  questions?: AdminReviewQuestion[]
  question_count?: number; questionCount?: number
}
export interface AdminReviewQuestion {
  id: number
  question_text?: string; questionText?: string
  question_type?: string; questionType?: string
  is_required?: boolean;  isRequired?: boolean
  display_order?: number; displayOrder?: number
  configuration?: { minimum?: number; maximum?: number }
  option_values?: { options?: { value: string; label?: string; numericScore?: number }[] }
  optionValues?:  { options?: { value: string; label?: string; numericScore?: number }[] }
  status?: string
}
export interface AnswerEntry {
  answer_value?: unknown
  user_id?: number; userId?: number
  user?: { id?: number; name?: string; first_name?: string; firstName?: string; last_name?: string; lastName?: string; email?: string }
  created_at?: string; createdAt?: string
}
export interface QuestionAnalytics {
  answer_count?: number; answerCount?: number
  average_numeric_value?: number; averageNumericValue?: number
  numeric_answer_count?: number
  answers?: AnswerEntry[]
  distribution?: Record<string, number>
}

export interface SubmissionEntry {
  id: number
  calculated_rating?: number; calculatedRating?: number
  submitted_at?: string;      submittedAt?: string
  respondent?: { user_id: number; name: string; email: string }
}
export interface RespondentAnswer {
  question: {
    id: number
    question_text?: string;  questionText?: string
    question_type?: string;  questionType?: string
    configuration?: { minimum?: number; maximum?: number }
    option_values?: { options?: { value: string; label?: string }[] }
    optionValues?:  { options?: { value: string; label?: string }[] }
  }
  answer_id?: number
  answer_value: unknown
  numeric_value?: number; numericValue?: number
  answered_at?: string;   answeredAt?: string
}
export interface RespondentSubmissionData {
  review_form?: { id: number; title?: string }
  respondent?: { user_id: number; name: string; email: string }
  submission_count?: number
  submissions?: Array<{
    id: number
    calculated_rating?: number
    submitted_at?: string
    answers: RespondentAnswer[]
  }>
}
// answer shape returned by the submissions endpoint questions[].answers[]
export interface GroupedAnswer {
  answer_id?: number;    answerId?: number
  submission_id?: number
  respondent?: { user_id: number; name: string; email?: string }
  answer_value?: unknown
  numeric_value?: number; numericValue?: number
  submitted_at?: string;  submittedAt?: string
}

export const FORM_STAGES = ['START_PROGRAM', 'MID_PROGRAM', 'END_OF_PROGRAM', 'AFTER_SESSION', 'CUSTOM']
export const QUESTION_TYPES = ['RATING', 'TEXT', 'TEXTAREA', 'RADIO', 'SINGLE_SELECT', 'CHECKBOX', 'MULTI_SELECT', 'YES_NO', 'YES_NO_MAYBE']

// Question option editor (for choice-type questions)
export function OptionEditor({ opts, onChange }: {
  opts: { value: string; label?: string }[]
  onChange: (opts: { value: string; label?: string }[]) => void
}) {
  function addOpt() { onChange([...opts, { value: '', label: '' }]) }
  function removeOpt(i: number) { onChange(opts.filter((_, j) => j !== i)) }
  function updateOpt(i: number, field: 'value' | 'label', v: string) {
    onChange(opts.map((o, j) => j === i ? { ...o, [field]: v } : o))
  }
  return (
    <div className="flex flex-col gap-2 mt-2">
      {opts.map((opt, i) => (
        <div key={i} className="flex items-center gap-2">
          <input value={opt.value} onChange={e => updateOpt(i, 'value', e.target.value)}
            placeholder="Value (e.g. YES)"
            className="flex-1 h-8 px-2.5 border border-border-def rounded-6 text-[12px] font-body focus:outline-hidden focus:border-[#d51520]" />
          <input value={opt.label ?? ''} onChange={e => updateOpt(i, 'label', e.target.value)}
            placeholder="Label (optional)"
            className="flex-1 h-8 px-2.5 border border-border-def rounded-6 text-[12px] font-body focus:outline-hidden focus:border-[#d51520]" />
          <button onClick={() => removeOpt(i)}
            className="w-7 h-7 flex items-center justify-center rounded-6 hover:bg-[#fef2f2] shrink-0">
            <Delete01Icon size={13} color="#d51520" strokeWidth={1.5} />
          </button>
        </div>
      ))}
      <button onClick={addOpt}
        className="flex items-center gap-1.5 text-[12px] font-semibold text-[#d51520] font-display hover:underline w-fit mt-1">
        <Add01Icon size={12} strokeWidth={2} />
        Add option
      </button>
    </div>
  )
}

export const REVIEW_TARGETS = ['PROGRAM', 'FACILITATOR']

// Question modal (create/edit)
export function QuestionModal({ formId, question, defaultReviewTarget, onClose, onSaved }: {
  formId: number
  question: AdminReviewQuestion | null
  defaultReviewTarget?: string
  onClose: () => void
  onSaved: () => void
}) {
  const [text,          setText]          = useState(question?.question_text ?? question?.questionText ?? '')
  const [type,          setType]          = useState(question?.question_type ?? question?.questionType ?? 'RATING')
  const [required,      setRequired]      = useState(question?.is_required  ?? question?.isRequired  ?? true)
  const [order,         setOrder]         = useState(question?.display_order ?? question?.displayOrder ?? 1)
  const [reviewTarget,  setReviewTarget]  = useState(defaultReviewTarget ?? 'PROGRAM')
  const [rMin,          setRMin]          = useState(question?.configuration?.minimum ?? 1)
  const [rMax,          setRMax]          = useState(question?.configuration?.maximum ?? 5)
  const [opts,          setOpts]          = useState<{ value: string; label?: string }[]>(
    (question?.option_values ?? question?.optionValues)?.options ?? []
  )
  const [saving,    setSaving]    = useState(false)
  const [error,     setError]     = useState('')

  const needsOptions = ['RADIO', 'SINGLE_SELECT', 'CHECKBOX', 'MULTI_SELECT'].includes(type)

  async function save() {
    if (!text.trim()) { setError('Question text is required.'); return }
    if (!reviewTarget) { setError('Review target is required.'); return }
    setSaving(true); setError('')
    // Send both camelCase and snake_case so backend accepts either mapping
    const payload: Record<string, unknown> = {
      questionText:  text.trim(),   question_text:  text.trim(),
      questionType:  type,          question_type:  type,
      reviewTarget:  reviewTarget,  review_target:  reviewTarget,
      is_required:   required,
      displayOrder:  order,         display_order:  order,
      status:        'ACTIVE',
    }
    if (type === 'RATING') payload.configuration = { minimum: rMin, maximum: rMax }
    if (needsOptions) {
      const filteredOpts = opts.filter(o => o.value.trim()).map(o => ({ value: o.value.trim(), label: o.label?.trim() || o.value.trim() }))
      if (filteredOpts.length === 0) { setError('Add at least one answer option.'); setSaving(false); return }
      payload.optionValues  = { options: filteredOpts }
      payload.option_values = { options: filteredOpts }
    }

    try {
      if (question) {
        await apiClient.put(`/admin/review-questions/${question.id}`, payload)
      } else {
        await apiClient.post(`/admin/review-forms/${formId}/questions`, payload)
      }
      onSaved()
    } catch (e) { setError(getApiError(e)) } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-12 shadow-[0px_12px_16px_-4px_rgba(16,24,40,0.08)] w-full max-w-[520px] max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f3f4f6]">
          <h3 className="text-[15px] font-bold text-text-pri font-display">{question ? 'Edit Question' : 'Add Question'}</h3>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-6 hover:bg-[#f3f4f6]">
            <Cancel01Icon size={15} color="#6b7280" strokeWidth={1.5} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4">
          {/* Question text */}
          <div>
            <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Question text <span className="text-[#d51520]">*</span></label>
            <textarea value={text} onChange={e => { setText(e.target.value); setError('') }} rows={3}
              placeholder="e.g. How clear were the facilitator's explanations?"
              className="w-full border border-border-def rounded-6 px-3 py-2 text-[13px] font-body resize-none focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
          </div>
          {/* Type + Review Target row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Question type</label>
              <select value={type} onChange={e => setType(e.target.value)}
                className="w-full h-9 px-2.5 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:border-[#d51520] bg-white">
                {QUESTION_TYPES.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Review target <span className="text-[#d51520]">*</span></label>
              <select value={reviewTarget} onChange={e => setReviewTarget(e.target.value)}
                className="w-full h-9 px-2.5 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:border-[#d51520] bg-white">
                {REVIEW_TARGETS.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
          </div>
          {/* Display order */}
          <div>
            <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Display order</label>
            <input type="number" value={order} onChange={e => setOrder(Number(e.target.value))} min={1}
              className="w-full h-9 px-2.5 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:border-[#d51520]" />
          </div>
          {/* Rating config */}
          {type === 'RATING' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Minimum</label>
                <input type="number" value={rMin} onChange={e => setRMin(Number(e.target.value))}
                  className="w-full h-9 px-2.5 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:border-[#d51520]" />
              </div>
              <div>
                <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Maximum</label>
                <input type="number" value={rMax} onChange={e => setRMax(Number(e.target.value))}
                  className="w-full h-9 px-2.5 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:border-[#d51520]" />
              </div>
            </div>
          )}
          {/* Choice options */}
          {needsOptions && (
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-0.5">Answer options <span className="text-[#d51520]">*</span></label>
              <OptionEditor opts={opts} onChange={setOpts} />
            </div>
          )}
          {/* Required toggle */}
          <label className="flex items-center gap-2.5 cursor-pointer">
            <div onClick={() => setRequired(v => !v)}
              className={`w-9 h-5 rounded-full transition-colors shrink-0 ${required ? 'bg-[#d51520]' : 'bg-border-def'}`}>
              <div className={`w-4 h-4 bg-white rounded-full shadow mt-0.5 transition-transform ${required ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </div>
            <span className="text-[13px] text-[#374151] font-body">Required question</span>
          </label>
          {error && <p className="text-[12px] text-[#d51520] font-body">{error}</p>}
        </div>
        <div className="px-6 py-4 border-t border-[#f3f4f6] flex items-center justify-end gap-2">
          <button onClick={onClose} className="h-9 px-4 border border-border-def text-[#374151] text-[13px] font-semibold font-display rounded-8 hover:bg-bg-hover">Cancel</button>
          <button onClick={save} disabled={saving}
            className="flex items-center gap-2 h-9 px-5 bg-[#d51520] hover:bg-brix-red-hover text-white text-[13px] font-semibold font-display rounded-8 disabled:opacity-50 transition-colors">
            {saving && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            {question ? 'Save changes' : 'Add question'}
          </button>
        </div>
      </div>
    </div>
  )
}

// Form modal (create/edit the review form itself)
export function FormModal({ cohortId, programId, form, onClose, onSaved }: {
  cohortId: string; programId: number | null
  form: AdminReviewForm | null
  onClose: () => void; onSaved: () => void
}) {
  const [title,   setTitle]   = useState(form?.title ?? '')
  const [desc,    setDesc]    = useState(form?.description ?? '')
  const [stage,   setStage]   = useState(form?.form_stage ?? form?.formStage ?? 'END_OF_PROGRAM')
  const [status,  setStatus]  = useState(form?.status ?? 'ACTIVE')
  const [anon,    setAnon]    = useState(form?.is_anonymous ?? false)
  const [multi,   setMulti]   = useState(form?.allow_multiple_submissions ?? false)
  const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  const [from,    setFrom]    = useState((form?.available_from ?? form?.availableFrom) ? (form?.available_from ?? form?.availableFrom ?? '').slice(0, 16) : (form ? '' : nowLocal))
  const [until,   setUntil]   = useState((form?.available_until ?? form?.availableUntil ?? '').slice(0, 16))
  const [saving,  setSaving]  = useState(false)
  const [error,   setError]   = useState('')

  async function save() {
    if (!title.trim()) { setError('Title is required.'); return }
    setSaving(true); setError('')
    // Resolve programId — editing form may have it even when parent state is null
    const pid = programId ?? form?.program_id ?? form?.programId ?? null
    if (!pid) { setError('Programme ID could not be resolved. Please try again.'); return }
    const payload: Record<string, unknown> = {
      title: title.trim(), description: desc.trim() || undefined,
      formStage: stage, form_stage: stage, status,
      is_anonymous: anon, isAnonymous: anon,
      allowMultipleSubmissions: multi, allow_multiple_submissions: multi,
      cohortId: Number(cohortId), cohort_id: Number(cohortId),
      programId: pid, program_id: pid,
      ...(from  ? { availableFrom: new Date(from).toISOString(), available_from: new Date(from).toISOString() } : {}),
      ...(until ? { availableUntil: new Date(until).toISOString(), available_until: new Date(until).toISOString() } : {}),
    }
    try {
      if (form) { await apiClient.put(`/admin/review-forms/${form.id}`, payload) }
      else      { await apiClient.post('/admin/review-forms', payload) }
      onSaved()
    } catch (e) { setError(getApiError(e)) } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-12 shadow-[0px_12px_16px_-4px_rgba(16,24,40,0.08)] w-full max-w-[480px] max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f3f4f6]">
          <h3 className="text-[15px] font-bold text-text-pri font-display">{form ? 'Edit Review Form' : 'Create Review Form'}</h3>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-6 hover:bg-[#f3f4f6]">
            <Cancel01Icon size={15} color="#6b7280" strokeWidth={1.5} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4">
          <div>
            <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Title <span className="text-[#d51520]">*</span></label>
            <input value={title} onChange={e => { setTitle(e.target.value); setError('') }}
              placeholder="e.g. End-of-programme review"
              className="w-full h-10 px-3 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
          </div>
          <div>
            <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Description</label>
            <textarea value={desc} onChange={e => setDesc(e.target.value)} rows={2}
              placeholder="Brief intro shown to students before they start"
              className="w-full border border-border-def rounded-6 px-3 py-2 text-[13px] font-body resize-none focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Form stage</label>
              <select value={stage} onChange={e => setStage(e.target.value)}
                className="w-full h-9 px-2.5 border border-border-def rounded-6 text-[12px] font-body focus:outline-hidden focus:border-[#d51520] bg-white">
                {FORM_STAGES.map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Status</label>
              <select value={status} onChange={e => setStatus(e.target.value)}
                className="w-full h-9 px-2.5 border border-border-def rounded-6 text-[12px] font-body focus:outline-hidden focus:border-[#d51520] bg-white">
                <option value="ACTIVE">Active</option>
                <option value="DRAFT">Draft</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Available from</label>
              <input type="datetime-local" value={from} onChange={e => setFrom(e.target.value)}
                className="w-full h-9 px-2.5 border border-border-def rounded-6 text-[12px] font-body focus:outline-hidden focus:border-[#d51520]" />
              <p className="text-[10px] text-text-mute font-body mt-1">Students only see this form after this date</p>
            </div>
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Available until</label>
              <input type="datetime-local" value={until} onChange={e => setUntil(e.target.value)}
                className="w-full h-9 px-2.5 border border-border-def rounded-6 text-[12px] font-body focus:outline-hidden focus:border-[#d51520]" />
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <div onClick={() => setAnon(v => !v)}
                className={`w-9 h-5 rounded-full transition-colors shrink-0 ${anon ? 'bg-[#d51520]' : 'bg-border-def'}`}>
                <div className={`w-4 h-4 bg-white rounded-full shadow mt-0.5 transition-transform ${anon ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </div>
              <span className="text-[13px] text-[#374151] font-body">Anonymous responses</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <div onClick={() => setMulti(v => !v)}
                className={`w-9 h-5 rounded-full transition-colors shrink-0 ${multi ? 'bg-[#d51520]' : 'bg-border-def'}`}>
                <div className={`w-4 h-4 bg-white rounded-full shadow mt-0.5 transition-transform ${multi ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </div>
              <span className="text-[13px] text-[#374151] font-body">Allow multiple submissions</span>
            </label>
          </div>
          {error && <p className="text-[12px] text-[#d51520] font-body">{error}</p>}
        </div>
        <div className="px-6 py-4 border-t border-[#f3f4f6] flex items-center justify-end gap-2">
          <button onClick={onClose} className="h-9 px-4 border border-border-def text-[#374151] text-[13px] font-semibold font-display rounded-8 hover:bg-bg-hover">Cancel</button>
          <button onClick={save} disabled={saving}
            className="flex items-center gap-2 h-9 px-5 bg-[#d51520] hover:bg-brix-red-hover text-white text-[13px] font-semibold font-display rounded-8 disabled:opacity-50 transition-colors">
            {saving && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            {form ? 'Save changes' : 'Create form'}
          </button>
        </div>
      </div>
    </div>
  )
}

// Analytics panel for a single question
export function QuestionAnalyticsPanel({
  question, cohortId, onClose,
}: { question: AdminReviewQuestion; cohortId: string; onClose: () => void }) {
  const [data,    setData]    = useState<QuestionAnalytics | null>(null)
  const [members, setMembers] = useState<Record<number, string>>({}) // userId → displayName
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchData = apiClient.get(`/admin/review-questions/${question.id}/answers`)
      .then(res => {
        const raw = res.data?.data ?? res.data
        setData(raw?.data ?? raw)
      })
      .catch(() => {})

    const fetchMembers = apiClient.get(`/admin/cohorts/${cohortId}/members?size=200`)
      .then(res => {
        const d = unwrap<{ members?: Member[] }>(res.data)
        const map: Record<number, string> = {}
        ;(Array.isArray(d?.members) ? d.members : []).forEach(m => {
          const uid = m.user?.id
          if (!uid) return
          const fn = (m.user as { firstName?: string; first_name?: string })?.firstName
            ?? (m.user as { firstName?: string; first_name?: string })?.first_name ?? ''
          const ln = (m.user as { lastName?: string; last_name?: string })?.lastName
            ?? (m.user as { lastName?: string; last_name?: string })?.last_name ?? ''
          const fullName = `${fn} ${ln}`.trim()
          const nameFromUser = (m.user as { name?: string })?.name ?? fullName
          const name = nameFromUser || (m.user?.email ?? `User #${uid}`)
          map[uid] = name
        })
        setMembers(map)
      })
      .catch(() => {})

    Promise.allSettled([fetchData, fetchMembers]).finally(() => setLoading(false))
  }, [question.id, cohortId])

  // Render a single answer value in a human-readable way
  function renderValue(val: unknown, qType: string): string {
    if (val === null || val === undefined) return '—'
    if (Array.isArray(val)) return val.length > 0 ? val.join(', ') : '—'
    if (typeof val === 'number') {
      if (qType === 'RATING') return `${val} / ${question.configuration?.maximum ?? 5}`
      return String(val)
    }
    return String(val) || '—'
  }

  function getStudentName(entry: AnswerEntry): string {
    // Try embedded user object first
    if (entry.user) {
      const u = entry.user
      const fn = (u as { firstName?: string; first_name?: string }).firstName
        ?? (u as { firstName?: string; first_name?: string }).first_name ?? ''
      const ln = (u as { lastName?: string; last_name?: string }).lastName
        ?? (u as { lastName?: string; last_name?: string }).last_name ?? ''
      const uFullName = `${fn} ${ln}`.trim()
      const uNameFromObj = (u as { name?: string }).name ?? uFullName
      return uNameFromObj || (u.email ?? 'Anonymous')
    }
    const uid = entry.user_id ?? entry.userId
    if (uid && members[uid]) return members[uid]
    if (uid) return `Student #${uid}`
    return 'Anonymous'
  }

  function getInitialsFromName(name: string): string {
    const parts = name.trim().split(' ').filter(Boolean)
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    return name.slice(0, 2).toUpperCase()
  }

  const qType = (question.question_type ?? question.questionType ?? '').toUpperCase()
  const answers = data?.answers ?? []
  const totalCount = data?.answer_count ?? data?.answerCount ?? answers.length
  const avgScore   = data?.average_numeric_value ?? data?.averageNumericValue

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-12 shadow-[0px_12px_16px_-4px_rgba(16,24,40,0.08)] w-full max-w-[560px] max-h-[88vh] flex flex-col">

        {/* Header */}
        <div className="flex items-start justify-between px-6 py-4 border-b border-[#f3f4f6] gap-4">
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-text-mute font-display mb-1">
              {qType.replace(/_/g, ' ')} question
            </p>
            <h3 className="text-[14px] font-bold text-text-pri font-display leading-snug">
              {question.question_text ?? question.questionText ?? 'Question'}
            </h3>
          </div>
          <button onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-6 hover:bg-[#f3f4f6] shrink-0 mt-0.5">
            <Cancel01Icon size={15} color="#6b7280" strokeWidth={1.5} />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loading01Icon size={20} className="animate-spin" color="#d51520" strokeWidth={1.5} />
          </div>
        ) : !data ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-6">
            <p className="text-[14px] font-semibold text-[#374151] font-display mb-1">No responses yet</p>
            <p className="text-[13px] text-[#4b5563] font-body">Students haven&apos;t answered this question.</p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">

            {/* Aggregate stats */}
            <div className="px-6 py-5 border-b border-[#f3f4f6]">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-bg-hover rounded-8 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-text-sec font-display mb-1">Total responses</p>
                  <p className="text-[28px] font-bold text-text-pri font-display leading-none">{totalCount}</p>
                </div>
                {avgScore != null && (
                  <div className="bg-bg-hover rounded-8 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-text-sec font-display mb-1">Average score</p>
                    <p className="text-[28px] font-bold text-text-pri font-display leading-none">
                      {avgScore.toFixed(1)}
                      <span className="text-[14px] font-medium text-text-mute ml-1">/ {question.configuration?.maximum ?? 5}</span>
                    </p>
                  </div>
                )}
              </div>

              {/* Distribution */}
              {data.distribution && Object.keys(data.distribution).length > 0 && (
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-text-sec font-display mb-3">Distribution</p>
                  {Object.entries(data.distribution).map(([key, count]) => {
                    const total = Object.values(data.distribution!).reduce((a, b) => a + b, 0)
                    const pct = total > 0 ? Math.round((count / total) * 100) : 0
                    return (
                      <div key={key} className="flex items-center gap-3 mb-2">
                        <span className="text-[12px] font-medium text-[#374151] font-body w-28 truncate shrink-0">{key}</span>
                        <div className="flex-1 h-2 bg-[#f3f4f6] rounded-full overflow-hidden">
                          <div className="h-2 bg-[#d51520] rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[11px] text-text-mute font-body w-12 text-right shrink-0">{count} ({pct}%)</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Individual responses */}
            <div className="px-6 pt-4 pb-2">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-text-sec font-display mb-3">
                Individual responses{answers.length > 0 ? ` — ${answers.length}` : ''}
              </p>
            </div>

            {answers.length === 0 ? (
              <div className="px-6 pb-6">
                <p className="text-[13px] text-text-mute font-body">No individual response data returned by the API.</p>
              </div>
            ) : (
              <div className="pb-4">
                {answers.map((entry, i) => {
                  const name    = getStudentName(entry)
                  const initials = getInitialsFromName(name)
                  const isAnon  = !entry.user_id && !entry.userId && !entry.user
                  const val     = renderValue(entry.answer_value, qType)
                  const isNumeric = typeof entry.answer_value === 'number'
                  const max = question.configuration?.maximum ?? 5

                  return (
                    <div key={i}
                      className="flex items-start gap-3 px-6 py-3.5 border-b border-bg-hover last:border-0 hover:bg-[#fafafa] transition-colors">
                      {/* Avatar */}
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                        isAnon ? 'bg-[#f3f4f6]' : 'bg-[#fef2f2]'
                      }`}>
                        <span className={`text-[10px] font-bold font-display ${
                          isAnon ? 'text-text-mute' : 'text-[#d51520]'
                        }`}>
                          {isAnon ? '?' : initials}
                        </span>
                      </div>

                      {/* Name */}
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-text-pri font-display leading-tight">{name}</p>
                        {(entry.created_at ?? entry.createdAt) && (
                          <p className="text-[11px] text-text-mute font-body mt-0.5">
                            {new Date(entry.created_at ?? entry.createdAt ?? '').toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </p>
                        )}
                      </div>

                      {/* Answer */}
                      <div className="shrink-0 text-right max-w-[180px]">
                        {qType === 'RATING' && isNumeric ? (
                          <div className="flex items-center gap-1 justify-end">
                            {Array.from({ length: max }, (_, n) => (
                              <div key={n} className={`w-4 h-4 rounded-[3px] ${
                                n < (entry.answer_value as number)
                                  ? 'bg-[#d51520]'
                                  : 'bg-[#f3f4f6]'
                              }`} />
                            ))}
                            <span className="text-[12px] font-bold text-text-pri font-display ml-1">
                              {entry.answer_value as number}
                            </span>
                          </div>
                        ) : Array.isArray(entry.answer_value) ? (
                          <div className="flex flex-wrap gap-1 justify-end">
                            {(entry.answer_value as string[]).map((v, vi) => (
                              <span key={vi} className="text-[11px] font-medium text-[#374151] bg-[#f3f4f6] px-2 py-0.5 rounded-4 font-body">
                                {v}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[13px] font-medium text-text-pri font-body text-right leading-snug">{val}</p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

          </div>
        )}
      </div>
    </div>
  )
}

export function ReviewsTab({ cohortId, programId }: { cohortId: string; programId: number | null }) {
  const [forms,         setForms]         = useState<AdminReviewForm[]>([])
  const [loading,       setLoading]       = useState(true)
  const [selectedForm,  setSelectedForm]  = useState<AdminReviewForm | null>(null)
  const [formQuestions, setFormQuestions] = useState<AdminReviewQuestion[]>([])
  const [loadingQs,     setLoadingQs]     = useState(false)
  const [showFormModal, setShowFormModal] = useState(false)
  const [editingForm,   setEditingForm]   = useState<AdminReviewForm | null>(null)
  const [showQModal,    setShowQModal]    = useState(false)
  const [editingQ,      setEditingQ]      = useState<AdminReviewQuestion | null>(null)
  const [deleteFormId,  setDeleteFormId]  = useState<number | null>(null)
  const [deleting,      setDeleting]      = useState(false)
  const [analyticsQ,    setAnalyticsQ]    = useState<AdminReviewQuestion | null>(null)
  const [deleteQId,     setDeleteQId]     = useState<number | null>(null)
  const [detailTab,     setDetailTab]     = useState<'questions' | 'responses'>('questions')
  // Responses tab state — keyed by question ID
  const [questionAnswers,    setQuestionAnswers]    = useState<Record<number, GroupedAnswer[]>>({})
  const [loadingRes,         setLoadingRes]         = useState(false)
  const [resError,           setResError]           = useState<string | null>(null)
  const [expandedQs,         setExpandedQs]         = useState<Set<number>>(new Set())
  // Two-mode state
  const [responseMode,       setResponseMode]       = useState<'grouped' | 'individual'>('grouped')
  const [submissions,        setSubmissions]        = useState<SubmissionEntry[]>([])
  const [selectedRespondent, setSelectedRespondent] = useState<SubmissionEntry | null>(null)
  const [respondentData,     setRespondentData]     = useState<RespondentSubmissionData | null>(null)
  const [loadingIndividual,  setLoadingIndividual]  = useState(false)

  function loadForms() {
    setLoading(true)
    const params = new URLSearchParams({ cohortId, size: '50' })
    if (programId) params.set('programId', String(programId))
    apiClient.get(`/admin/review-forms?${params}`)
      .then(res => {
        const raw = res.data?.data ?? res.data
        const inner = raw?.data ?? raw
        const list: AdminReviewForm[] = Array.isArray(inner)                   ? inner
          : Array.isArray(inner?.review_forms) ? inner.review_forms
          : Array.isArray(inner?.forms)        ? inner.forms
          : Array.isArray(inner?.content)      ? inner.content
          : []
        setForms(list)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadForms() }, [cohortId, programId]) // eslint-disable-line react-hooks/exhaustive-deps

  function loadResponses(questions: AdminReviewQuestion[]) {
    if (!selectedForm) return
    setLoadingRes(true); setResError(null)
    setQuestionAnswers({}); setSubmissions([])
    setSelectedRespondent(null); setRespondentData(null); setResponseMode('grouped')
    apiClient.get(`/admin/review-forms/${selectedForm.id}/submissions?status=SUBMITTED&size=100`)
      .then(res => {
        const raw   = res.data?.data ?? res.data
        const inner = raw?.data ?? raw
        // Respondents list (for individual mode)
        const subs: SubmissionEntry[] = Array.isArray(inner?.submissions) ? inner.submissions : []
        setSubmissions(subs)
        // questions[].answers[] (for grouped mode)
        const apiQs: Array<{ id: number; answers?: GroupedAnswer[] }> =
          Array.isArray(inner?.questions) ? inner.questions : []
        const map: Record<number, GroupedAnswer[]> = {}
        apiQs.forEach(q => { map[q.id] = Array.isArray(q.answers) ? q.answers : [] })
        questions.forEach(q => { if (!(q.id in map)) map[q.id] = [] })
        setQuestionAnswers(map)
        const withAnswers = new Set(
          Object.entries(map).filter(([, v]) => v.length > 0).map(([k]) => Number(k))
        )
        setExpandedQs(withAnswers)
      })
      .catch(err => setResError(getApiError(err)))
      .finally(() => setLoadingRes(false))
  }

  function loadIndividualAnswers(submission: SubmissionEntry) {
    if (!selectedForm || !submission.respondent?.user_id) return
    setSelectedRespondent(submission)
    setLoadingIndividual(true)
    setRespondentData(null)
    apiClient.get(`/admin/review-forms/${selectedForm.id}/users/${submission.respondent.user_id}/submissions?status=SUBMITTED`)
      .then(res => {
        const raw  = res.data?.data ?? res.data
        const data: RespondentSubmissionData = raw?.data ?? raw
        setRespondentData(data)
      })
      .catch(() => setRespondentData(null))
      .finally(() => setLoadingIndividual(false))
  }

  function loadFormDetail(form: AdminReviewForm) {
    setDetailTab('questions'); setExpandedQs(new Set()); setQuestionAnswers({})
    setSelectedForm(form); setLoadingQs(true)
    apiClient.get(`/admin/review-forms/${form.id}`)
      .then(res => {
        const raw = res.data?.data ?? res.data
        const data: AdminReviewForm = raw?.data ?? raw
        const qs: AdminReviewQuestion[] = Array.isArray(data?.questions)
          ? [...data.questions].sort((a, b) => (a.display_order ?? a.displayOrder ?? 0) - (b.display_order ?? b.displayOrder ?? 0))
          : []
        setFormQuestions(qs)
        const enriched = data ?? form
        setSelectedForm(enriched)
        // sync question count back into the forms list
        setForms(prev => prev.map(f => f.id === form.id
          ? { ...f, question_count: qs.length, questionCount: qs.length }
          : f
        ))
      })
      .catch(() => {})
      .finally(() => setLoadingQs(false))
  }

  async function deleteForm() {
    if (!deleteFormId) return
    setDeleting(true)
    try {
      await apiClient.delete(`/admin/review-forms/${deleteFormId}`)
      setDeleteFormId(null)
      if (selectedForm?.id === deleteFormId) setSelectedForm(null)
      loadForms()
    } catch { } finally { setDeleting(false) }
  }

  async function deleteQuestion() {
    if (!deleteQId) return
    setDeleting(true)
    try {
      await apiClient.delete(`/admin/review-questions/${deleteQId}`)
      setDeleteQId(null)
      if (selectedForm) loadFormDetail(selectedForm)
    } catch { } finally { setDeleting(false) }
  }

  // ── Forms list view ────────────────────────────────────────────────────────
  if (!selectedForm) {
    return (
      <div className="flex flex-col h-full">
        {/* Toolbar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f3f4f6]">
          <div>
            <p className="text-[14px] font-bold text-text-pri font-display">Review Forms</p>
            <p className="text-[12px] text-[#4b5563] font-body mt-0.5">{forms.length} form{forms.length !== 1 ? 's' : ''} for this cohort</p>
          </div>
          <button onClick={() => { setEditingForm(null); setShowFormModal(true) }}
            className="flex items-center gap-2 h-9 px-4 bg-[#d51520] hover:bg-brix-red-hover text-white text-[13px] font-semibold font-display rounded-8 transition-colors">
            <Add01Icon size={14} strokeWidth={2} />
            Create form
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loading01Icon size={20} className="animate-spin" color="#d51520" strokeWidth={1.5} />
          </div>
        ) : forms.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center px-6">
            <div className="w-14 h-14 rounded-12 bg-bg-hover flex items-center justify-center mb-4">
              <MessageQuestionIcon size={24} color="#d1d5db" strokeWidth={1.5} />
            </div>
            <p className="text-[14px] font-semibold text-[#374151] font-display mb-1">No review forms yet</p>
            <p className="text-[13px] text-[#4b5563] font-body max-w-[280px]">
              Create your first review form. Students will answer it as part of the curriculum.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            {forms.map(f => {
              const stage = (f.form_stage ?? f.formStage ?? '').replace(/_/g, ' ')
              const qCount = f.question_count ?? f.questionCount ?? f.questions?.length ?? 0
              const isActive = (f.status ?? '').toUpperCase() === 'ACTIVE'
              return (
                <div key={f.id}
                  className="flex items-center gap-4 px-6 py-4 border-b border-[#f3f4f6] hover:bg-[#fafafa] transition-colors cursor-pointer"
                  onClick={() => loadFormDetail(f)}>
                  <div className="w-10 h-10 rounded-8 bg-[#fef2f2] flex items-center justify-center shrink-0">
                    <MessageQuestionIcon size={18} color="#d51520" strokeWidth={1.5} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-text-pri font-display truncate">{f.title ?? 'Untitled Form'}</p>
                    <p className="text-[11px] text-[#4b5563] font-body mt-0.5">
                      {stage.toLowerCase() || 'No stage'} · {qCount} question{qCount !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                    isActive ? 'bg-status-success-bg text-[#027a48]' : 'bg-[#f3f4f6] text-text-sec'
                  }`}>
                    {f.status ?? 'DRAFT'}
                  </span>
                  <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                    <button onClick={() => { setEditingForm(f); setShowFormModal(true) }}
                      className="w-8 h-8 flex items-center justify-center rounded-6 hover:bg-[#f3f4f6]">
                      <PencilEdit01Icon size={14} color="#4b5563" strokeWidth={1.5} />
                    </button>
                    <button onClick={() => setDeleteFormId(f.id)}
                      className="w-8 h-8 flex items-center justify-center rounded-6 hover:bg-[#fef2f2]">
                      <Delete01Icon size={14} color="#d51520" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Form modal */}
        {showFormModal && (
          <FormModal cohortId={cohortId} programId={programId}
            form={editingForm}
            onClose={() => setShowFormModal(false)}
            onSaved={() => { setShowFormModal(false); loadForms() }}
          />
        )}

        {/* Delete confirm */}
        {deleteFormId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
            <div className="bg-white rounded-12 shadow-lg w-full max-w-[360px] p-6">
              <p className="text-[15px] font-bold text-text-pri font-display mb-2">Delete form?</p>
              <p className="text-[13px] text-[#4b5563] font-body mb-5">This will permanently delete the form and all its questions.</p>
              <div className="flex items-center justify-end gap-2">
                <button onClick={() => setDeleteFormId(null)} className="h-9 px-4 border border-border-def text-[#374151] text-[13px] font-semibold font-display rounded-8 hover:bg-bg-hover">Cancel</button>
                <button onClick={deleteForm} disabled={deleting}
                  className="flex items-center gap-2 h-9 px-5 bg-[#d51520] text-white text-[13px] font-semibold font-display rounded-8 disabled:opacity-50">
                  {deleting && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ── Form detail / question builder ─────────────────────────────────────────
  return (
    <div className="flex flex-col h-full">
      {/* Detail header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-[#f3f4f6]">
        <button onClick={() => setSelectedForm(null)}
          className="w-8 h-8 flex items-center justify-center rounded-6 hover:bg-[#f3f4f6] shrink-0">
          <ArrowLeft01Icon size={16} color="#4b5563" strokeWidth={1.5} />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold text-text-pri font-display truncate">{selectedForm.title}</p>
          <p className="text-[11px] text-[#4b5563] font-body mt-0.5">
            {(selectedForm.form_stage ?? selectedForm.formStage ?? '').replace(/_/g, ' ').toLowerCase() || 'No stage'}
            {' · '}{formQuestions.length} question{formQuestions.length !== 1 ? 's' : ''}
          </p>
        </div>
        {detailTab === 'questions' && (
          <button onClick={() => { setEditingQ(null); setShowQModal(true) }}
            className="flex items-center gap-2 h-8 px-3 bg-[#d51520] hover:bg-brix-red-hover text-white text-[12px] font-semibold font-display rounded-[7px] transition-colors shrink-0">
            <Add01Icon size={13} strokeWidth={2} />
            Add question
          </button>
        )}
      </div>

      {/* Tab bar */}
      <div className="flex border-b border-[#f3f4f6] px-6">
        {(['questions', 'responses'] as const).map(tab => (
          <button key={tab}
            onClick={() => {
              setDetailTab(tab)
              if (tab === 'responses') loadResponses(formQuestions)
            }}
            className={`py-2.5 mr-5 text-[13px] font-semibold font-display border-b-2 transition-colors capitalize ${
              detailTab === tab ? 'border-[#d51520] text-[#d51520]' : 'border-transparent text-[#4b5563] hover:text-[#374151]'
            }`}>
            {tab}
          </button>
        ))}
      </div>

      {/* Questions tab */}
      {detailTab === 'questions' && (loadingQs ? (
        <div className="flex items-center justify-center py-16">
          <Loading01Icon size={20} className="animate-spin" color="#d51520" strokeWidth={1.5} />
        </div>
      ) : formQuestions.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center px-6">
          <p className="text-[13px] font-semibold text-[#374151] font-display mb-1">No questions yet</p>
          <p className="text-[12px] text-[#4b5563] font-body">Click &quot;Add question&quot; to build this review form.</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          {formQuestions.map((q, i) => {
            const qType = q.question_type ?? q.questionType ?? ''
            const qText = q.question_text ?? q.questionText ?? `Question ${i + 1}`
            return (
              <div key={q.id} className="flex items-start gap-3 px-6 py-4 border-b border-[#f3f4f6] hover:bg-[#fafafa]">
                <div className="w-7 h-7 rounded-6 bg-[#f3f4f6] flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-[10px] font-bold text-text-sec font-display">{String(i + 1).padStart(2, '0')}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-text-pri font-display leading-snug">{qText}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] font-semibold text-text-sec bg-[#f3f4f6] px-2 py-0.5 rounded-full font-display">
                      {qType.replace(/_/g, ' ')}
                    </span>
                    {(q.is_required ?? q.isRequired) && (
                      <span className="text-[10px] font-semibold text-[#d51520] bg-[#fef2f2] px-2 py-0.5 rounded-full font-display">Required</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => setAnalyticsQ(q)}
                    className="w-7 h-7 flex items-center justify-center rounded-6 hover:bg-[#f3f4f6]" title="View responses">
                    <BarChartIcon size={13} color="#4b5563" strokeWidth={1.5} />
                  </button>
                  <button onClick={() => { setEditingQ(q); setShowQModal(true) }}
                    className="w-7 h-7 flex items-center justify-center rounded-6 hover:bg-[#f3f4f6]">
                    <PencilEdit01Icon size={13} color="#4b5563" strokeWidth={1.5} />
                  </button>
                  <button onClick={() => setDeleteQId(q.id)}
                    className="w-7 h-7 flex items-center justify-center rounded-6 hover:bg-[#fef2f2]">
                    <Delete01Icon size={13} color="#d51520" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ))}

      {/* Responses tab */}
      {detailTab === 'responses' && (
        <div className="flex-1 overflow-y-auto flex flex-col">
          {loadingRes ? (
            <div className="flex items-center justify-center py-16">
              <Loading01Icon size={20} className="animate-spin" color="#d51520" strokeWidth={1.5} />
            </div>
          ) : resError ? (
            <div className="m-6 flex items-center gap-3 bg-[#fef2f2] border border-[#fecdca] rounded-10 p-4">
              <AlertCircleIcon size={16} color="#d51520" strokeWidth={1.5} />
              <p className="text-[13px] text-[#d51520] font-body">{resError}</p>
            </div>
          ) : formQuestions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center px-6">
              <div className="w-14 h-14 rounded-12 bg-bg-hover flex items-center justify-center mb-4">
                <MessageQuestionIcon size={24} color="#d1d5db" strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold text-[#374151] font-display mb-1">No questions yet</p>
              <p className="text-[13px] text-[#4b5563] font-body max-w-[260px]">
                Add questions to this form first before viewing responses.
              </p>
            </div>
          ) : (
            <>
              {/* Mode toggle + stats bar */}
              <div className="flex items-center justify-between px-6 py-3 border-b border-[#f3f4f6] bg-white shrink-0">
                <div className="flex items-center gap-1 p-0.5 bg-[#f3f4f6] rounded-8">
                  <button
                    onClick={() => { setResponseMode('grouped'); setSelectedRespondent(null); setRespondentData(null) }}
                    className={`px-3 py-1.5 rounded-6 text-[12px] font-semibold font-display transition-all ${
                      responseMode === 'grouped'
                        ? 'bg-white text-text-pri shadow-[0px_1px_2px_rgba(16,24,40,0.08)]'
                        : 'text-text-sec hover:text-[#374151]'
                    }`}>
                    By Question
                  </button>
                  {!(selectedForm?.is_anonymous) && (
                    <button
                      onClick={() => setResponseMode('individual')}
                      className={`px-3 py-1.5 rounded-6 text-[12px] font-semibold font-display transition-all ${
                        responseMode === 'individual'
                          ? 'bg-white text-text-pri shadow-[0px_1px_2px_rgba(16,24,40,0.08)]'
                          : 'text-text-sec hover:text-[#374151]'
                      }`}>
                      By Student
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[12px] text-text-mute font-body">
                    {submissions.length} submission{submissions.length !== 1 ? 's' : ''}
                  </span>
                  {selectedForm?.is_anonymous && (
                    <span className="text-[10px] font-semibold text-text-sec bg-[#f3f4f6] px-2 py-0.5 rounded-full font-display">Anonymous</span>
                  )}
                </div>
              </div>

              {/* ── GROUPED MODE ──────────────────────────────────────────── */}
              {responseMode === 'grouped' && (
                <div className="flex-1 overflow-y-auto">
                  {formQuestions.map((q, qi) => {
                    const answers   = questionAnswers[q.id] ?? []
                    const isExpanded = expandedQs.has(q.id)
                    const qType     = (q.question_type ?? q.questionType ?? '').toUpperCase()
                    const isChoice  = ['RADIO', 'SINGLE_SELECT', 'CHECKBOX', 'MULTI_SELECT', 'YES_NO', 'YES_NO_MAYBE'].includes(qType)
                    const isRating  = qType === 'RATING'
                    const isText    = ['TEXT', 'TEXTAREA'].includes(qType)
                    const max       = q.configuration?.maximum ?? 5

                    // Build distribution for chart
                    let distribution: Array<{ label: string; count: number }> = []
                    if (isRating && answers.length > 0) {
                      const counts: Record<number, number> = {}
                      for (let r = 1; r <= max; r++) counts[r] = 0
                      answers.forEach(a => {
                        const v = typeof a.answer_value === 'number' ? a.answer_value
                          : typeof a.numeric_value === 'number' ? a.numeric_value
                          : typeof a.numericValue === 'number'  ? a.numericValue
                          : Number(a.answer_value)
                        if (!isNaN(v) && v >= 1 && v <= max) counts[v] = (counts[v] ?? 0) + 1
                      })
                      distribution = Object.entries(counts).map(([k, c]) => ({ label: `${k} star${Number(k) !== 1 ? 's' : ''}`, count: c }))
                    } else if (isChoice && answers.length > 0) {
                      const counts: Record<string, number> = {}
                      answers.forEach(a => {
                        const val = a.answer_value
                        const vals = Array.isArray(val) ? val : [val]
                        vals.forEach(v => { const s = String(v ?? ''); if (s) counts[s] = (counts[s] ?? 0) + 1 })
                      })
                      distribution = Object.entries(counts).sort((x, y) => y[1] - x[1]).map(([k, c]) => ({ label: k, count: c }))
                    }
                    const distTotal = distribution.reduce((s, d) => s + d.count, 0)

                    // Average for RATING
                    const numericVals = isRating ? answers.map(a => {
                      const v = typeof a.answer_value === 'number' ? a.answer_value
                        : typeof a.numeric_value === 'number' ? a.numeric_value
                        : typeof a.numericValue === 'number'  ? a.numericValue
                        : Number(a.answer_value)
                      return isNaN(v) ? null : v
                    }).filter((v): v is number => v !== null) : []
                    const avg = numericVals.length > 0
                      ? numericVals.reduce((s, v) => s + v, 0) / numericVals.length
                      : null

                    return (
                      <div key={q.id} className="border-b border-[#f3f4f6] last:border-b-0">
                        <button
                          onClick={() => setExpandedQs(prev => {
                            const next = new Set(prev)
                            if (next.has(q.id)) next.delete(q.id); else next.add(q.id)
                            return next
                          })}
                          className="w-full flex items-center gap-3 px-6 py-4 hover:bg-[#fafafa] transition-colors text-left"
                        >
                          <div className="w-6 h-6 rounded-full bg-[#f3f4f6] flex items-center justify-center shrink-0">
                            <span className="text-[10px] font-bold text-text-sec font-display">{qi + 1}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-semibold text-text-pri font-display leading-snug">
                              {q.question_text ?? q.questionText ?? `Question ${qi + 1}`}
                            </p>
                            <p className="text-[11px] text-text-sec font-body capitalize">
                              {qType.toLowerCase().replace(/_/g, ' ')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {isRating && avg !== null && (
                              <span className="text-[12px] font-bold text-[#d51520] font-display">{avg.toFixed(1)}</span>
                            )}
                            <span className="text-[11px] text-text-mute font-body">
                              {answers.length} response{answers.length !== 1 ? 's' : ''}
                            </span>
                            {isExpanded
                              ? <ArrowDown01Icon size={14} color="#4b5563" strokeWidth={1.5} />
                              : <ArrowRight01Icon size={14} color="#4b5563" strokeWidth={1.5} />}
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="px-6 pb-5 pt-1 bg-[#fafafa] border-t border-[#f3f4f6]">
                            {answers.length === 0 ? (
                              <p className="text-[12px] text-text-mute font-body py-3">No responses for this question yet.</p>
                            ) : (isRating || isChoice) ? (
                              <div className="pt-3">
                                {/* Summary row */}
                                <div className="flex items-center gap-4 mb-4">
                                  <div className="bg-white border border-[#eaecf0] rounded-8 px-4 py-2.5 text-center">
                                    <p className="text-[11px] font-semibold uppercase tracking-widest text-text-mute font-display mb-0.5">Responses</p>
                                    <p className="text-[22px] font-bold text-text-pri font-display leading-none">{answers.length}</p>
                                  </div>
                                  {isRating && avg !== null && (
                                    <div className="bg-white border border-[#eaecf0] rounded-8 px-4 py-2.5 text-center">
                                      <p className="text-[11px] font-semibold uppercase tracking-widest text-text-mute font-display mb-0.5">Avg Score</p>
                                      <p className="text-[22px] font-bold text-[#d51520] font-display leading-none">
                                        {avg.toFixed(1)}
                                        <span className="text-[12px] font-medium text-text-mute ml-0.5">/{max}</span>
                                      </p>
                                    </div>
                                  )}
                                </div>
                                {/* Distribution bars */}
                                {distribution.length > 0 && (
                                  <div className="flex flex-col gap-2">
                                    {distribution.map(({ label, count }) => {
                                      const pct = distTotal > 0 ? Math.round((count / distTotal) * 100) : 0
                                      return (
                                        <div key={label} className="flex items-center gap-3">
                                          <span className="text-[12px] font-medium text-[#374151] font-body w-24 truncate shrink-0">{label}</span>
                                          <div className="flex-1 h-2 bg-border-def rounded-full overflow-hidden">
                                            <div className="h-2 bg-[#d51520] rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
                                          </div>
                                          <span className="text-[11px] text-text-mute font-body w-16 text-right shrink-0 tabular-nums">
                                            {count} · {pct}%
                                          </span>
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}
                                {/* Individual answers below chart (non-anonymous only) */}
                                {!selectedForm?.is_anonymous && answers.length > 0 && (
                                  <div className="mt-4 pt-3 border-t border-[#f3f4f6]">
                                    <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-text-mute font-display mb-2">Individual answers</p>
                                    <div className="flex flex-col gap-1">
                                      {answers.map((a, ai) => {
                                        const name = a.respondent?.name ?? `Respondent ${ai + 1}`
                                        const rawVal = a.answer_value
                                        const displayVal = Array.isArray(rawVal) ? (rawVal as string[]).join(', ')
                                          : rawVal !== null && rawVal !== undefined ? String(rawVal) : '—'
                                        return (
                                          <div key={ai} className="flex items-center gap-2 py-1.5 border-b border-bg-hover last:border-0">
                                            <div className="w-6 h-6 rounded-full bg-[#fef2f2] flex items-center justify-center shrink-0">
                                              <span className="text-[9px] font-bold text-[#d51520] font-display">
                                                {getInitials(name)}
                                              </span>
                                            </div>
                                            <span className="text-[12px] font-medium text-[#374151] font-body flex-1 truncate">{name}</span>
                                            {isRating ? (
                                              <div className="flex items-center gap-0.5 shrink-0">
                                                {Array.from({ length: max }, (_, n) => (
                                                  <div key={n} className={`w-3 h-3 rounded-2 ${n < Number(rawVal) ? 'bg-[#d51520]' : 'bg-border-def'}`} />
                                                ))}
                                                <span className="text-[11px] font-bold text-text-pri font-display ml-1">{String(rawVal)}</span>
                                              </div>
                                            ) : (
                                              <span className="text-[12px] text-text-pri font-body shrink-0 max-w-[160px] truncate">{displayVal}</span>
                                            )}
                                          </div>
                                        )
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ) : isText ? (
                              // Text responses — list
                              <div className="flex flex-col gap-2 pt-3">
                                {answers.map((a, ai) => {
                                  const name = a.respondent?.name ?? (selectedForm?.is_anonymous ? 'Anonymous' : `Respondent ${ai + 1}`)
                                  const val  = a.answer_value !== null && a.answer_value !== undefined ? String(a.answer_value) : '—'
                                  return (
                                    <div key={ai} className="bg-white border border-[#eaecf0] rounded-8 px-4 py-3">
                                      {!selectedForm?.is_anonymous && (
                                        <p className="text-[10px] font-semibold text-text-mute font-display mb-1 uppercase tracking-wider">{name}</p>
                                      )}
                                      <p className="text-[13px] text-text-pri font-body leading-relaxed">{val}</p>
                                    </div>
                                  )
                                })}
                              </div>
                            ) : (
                              // Fallback for other types
                              <div className="flex flex-col gap-2 pt-3">
                                {answers.map((a, ai) => {
                                  const name = a.respondent?.name ?? `Respondent ${ai + 1}`
                                  const rawVal = a.answer_value
                                  const displayVal = Array.isArray(rawVal) ? (rawVal as string[]).join(', ')
                                    : rawVal !== null && rawVal !== undefined ? String(rawVal) : '—'
                                  return (
                                    <div key={ai} className="flex items-center gap-3 py-2 border-b border-bg-hover last:border-0">
                                      <div className="w-6 h-6 rounded-full bg-[#fef2f2] flex items-center justify-center shrink-0">
                                        <span className="text-[9px] font-bold text-[#d51520] font-display">{getInitials(name)}</span>
                                      </div>
                                      <span className="text-[12px] font-medium text-[#374151] font-body flex-1 truncate">{name}</span>
                                      <span className="text-[12px] text-text-pri font-body shrink-0">{displayVal}</span>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {/* ── INDIVIDUAL MODE ───────────────────────────────────────── */}
              {responseMode === 'individual' && (
                <div className="flex-1 flex overflow-hidden">
                  {/* Left: respondent list */}
                  <div className="w-[220px] shrink-0 border-r border-[#f3f4f6] overflow-y-auto bg-[#fafafa]">
                    {submissions.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
                        <p className="text-[12px] text-text-mute font-body">No submissions yet.</p>
                      </div>
                    ) : submissions.map((sub, si) => {
                      const name   = sub.respondent?.name ?? `Respondent ${si + 1}`
                      const email  = sub.respondent?.email ?? ''
                      const rating = sub.calculated_rating ?? sub.calculatedRating
                      const isActive = selectedRespondent?.id === sub.id
                      return (
                        <button
                          key={sub.id}
                          onClick={() => loadIndividualAnswers(sub)}
                          className={`w-full text-left px-4 py-3 border-b border-[#f3f4f6] last:border-0 transition-colors flex items-start gap-2.5 ${
                            isActive ? 'bg-[#fef2f2] border-l-2 border-l-[#d51520]' : 'hover:bg-white'
                          }`}>
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                            isActive ? 'bg-[#d51520]' : 'bg-[#f3f4f6]'
                          }`}>
                            <span className={`text-[9px] font-bold font-display ${isActive ? 'text-white' : 'text-text-sec'}`}>
                              {getInitials(name)}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={`text-[12px] font-semibold font-display leading-tight truncate ${isActive ? 'text-[#d51520]' : 'text-text-pri'}`}>
                              {name}
                            </p>
                            {email && <p className="text-[10px] text-text-mute font-body truncate mt-0.5">{email}</p>}
                            {rating != null && (
                              <p className="text-[10px] text-text-sec font-body mt-0.5">
                                {rating.toFixed(1)} avg
                              </p>
                            )}
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  {/* Right: selected respondent's answers */}
                  <div className="flex-1 overflow-y-auto">
                    {!selectedRespondent ? (
                      <div className="flex flex-col items-center justify-center h-full py-16 text-center px-6">
                        <div className="w-12 h-12 rounded-10 bg-[#f3f4f6] flex items-center justify-center mb-3">
                          <UserGroup02Icon size={20} color="#d1d5db" strokeWidth={1.5} />
                        </div>
                        <p className="text-[13px] font-semibold text-[#374151] font-display mb-1">Select a student</p>
                        <p className="text-[12px] text-text-mute font-body">
                          Click a name on the left to see their answers.
                        </p>
                      </div>
                    ) : loadingIndividual ? (
                      <div className="flex items-center justify-center py-16">
                        <Loading01Icon size={18} className="animate-spin" color="#d51520" strokeWidth={1.5} />
                      </div>
                    ) : !respondentData ? (
                      <div className="flex flex-col items-center justify-center py-16 text-center px-6">
                        <p className="text-[13px] font-semibold text-[#374151] font-display mb-1">No answers found</p>
                        <p className="text-[12px] text-text-mute font-body">This student&apos;s responses could not be loaded.</p>
                      </div>
                    ) : (() => {
                      const respondent = respondentData.respondent
                      const allAnswers: RespondentAnswer[] = respondentData.submissions?.flatMap(s => s.answers) ?? []
                      const submittedAt = respondentData.submissions?.[0]?.submitted_at
                      return (
                        <div className="p-5">
                          {/* Respondent header */}
                          <div className="flex items-center gap-3 mb-5 pb-4 border-b border-[#f3f4f6]">
                            <div className="w-9 h-9 rounded-full bg-[#d51520] flex items-center justify-center shrink-0">
                              <span className="text-[11px] font-bold text-white font-display">{getInitials(respondent?.name ?? '?')}</span>
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-[14px] font-bold text-text-pri font-display">{respondent?.name ?? '—'}</p>
                              <p className="text-[11px] text-text-mute font-body">
                                {respondent?.email ?? ''}
                                {submittedAt ? ` · Submitted ${new Date(submittedAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
                              </p>
                            </div>
                            {/* Navigation arrows */}
                            <div className="flex items-center gap-1 shrink-0">
                              {(() => {
                                const idx = submissions.findIndex(s => s.id === selectedRespondent.id)
                                const prev = idx > 0 ? submissions[idx - 1] : null
                                const next = idx < submissions.length - 1 ? submissions[idx + 1] : null
                                return (
                                  <>
                                    <button
                                      disabled={!prev}
                                      onClick={() => prev && loadIndividualAnswers(prev)}
                                      className="w-7 h-7 flex items-center justify-center rounded-6 border border-border-def hover:bg-bg-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                                      <ArrowLeft01Icon size={13} color="#4b5563" strokeWidth={1.5} />
                                    </button>
                                    <button
                                      disabled={!next}
                                      onClick={() => next && loadIndividualAnswers(next)}
                                      className="w-7 h-7 flex items-center justify-center rounded-6 border border-border-def hover:bg-bg-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                                      <ArrowRight01Icon size={13} color="#4b5563" strokeWidth={1.5} />
                                    </button>
                                    <span className="text-[11px] text-text-mute font-body ml-1">
                                      {submissions.findIndex(s => s.id === selectedRespondent.id) + 1}/{submissions.length}
                                    </span>
                                  </>
                                )
                              })()}
                            </div>
                          </div>
                          {/* Answers */}
                          <div className="flex flex-col gap-3">
                            {allAnswers.map((ra, rai) => {
                              const qText = ra.question.question_text ?? ra.question.questionText ?? `Question ${rai + 1}`
                              const qType = (ra.question.question_type ?? ra.question.questionType ?? '').toUpperCase()
                              const max   = ra.question.configuration?.maximum ?? 5
                              const val   = ra.answer_value
                              const isUnanswered = val === null || val === undefined
                              return (
                                <div key={rai} className={`rounded-8 border px-4 py-3.5 ${
                                  isUnanswered ? 'bg-[#fafafa] border-[#f3f4f6]' : 'bg-white border-[#eaecf0]'
                                }`}>
                                  <p className="text-[12px] font-semibold text-[#374151] font-display mb-2 leading-snug">{qText}</p>
                                  {isUnanswered ? (
                                    <p className="text-[12px] text-[#d1d5db] font-body italic">Not answered</p>
                                  ) : qType === 'RATING' ? (
                                    <div className="flex items-center gap-1.5">
                                      {Array.from({ length: max }, (_, n) => (
                                        <div key={n} className={`w-5 h-5 rounded-4 ${n < Number(val) ? 'bg-[#d51520]' : 'bg-[#f3f4f6]'}`} />
                                      ))}
                                      <span className="text-[14px] font-bold text-text-pri font-display ml-1">{String(val)}<span className="text-[11px] text-text-mute font-normal">/{max}</span></span>
                                    </div>
                                  ) : Array.isArray(val) ? (
                                    <div className="flex flex-wrap gap-1.5">
                                      {(val as string[]).map((v, vi) => (
                                        <span key={vi} className="text-[12px] font-medium text-[#374151] bg-[#f3f4f6] px-2 py-0.5 rounded-4 font-body">{v}</span>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-[13px] text-text-pri font-body leading-relaxed">{String(val)}</p>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })()}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {showQModal && (
        <QuestionModal
          formId={selectedForm.id}
          question={editingQ}
          defaultReviewTarget={selectedForm.reviewTarget ?? selectedForm.review_target ?? 'PROGRAM'}
          onClose={() => setShowQModal(false)}
          onSaved={() => { setShowQModal(false); loadFormDetail(selectedForm) }}
        />
      )}

      {analyticsQ && (
        <QuestionAnalyticsPanel question={analyticsQ} cohortId={cohortId} onClose={() => setAnalyticsQ(null)} />
      )}

      {deleteQId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="bg-white rounded-12 shadow-lg w-full max-w-[360px] p-6">
            <p className="text-[15px] font-bold text-text-pri font-display mb-2">Delete question?</p>
            <p className="text-[13px] text-[#4b5563] font-body mb-5">This will permanently remove this question and all its responses.</p>
            <div className="flex items-center justify-end gap-2">
              <button onClick={() => setDeleteQId(null)} className="h-9 px-4 border border-border-def text-[#374151] text-[13px] font-semibold font-display rounded-8 hover:bg-bg-hover">Cancel</button>
              <button onClick={deleteQuestion} disabled={deleting}
                className="flex items-center gap-2 h-9 px-5 bg-[#d51520] text-white text-[13px] font-semibold font-display rounded-8 disabled:opacity-50">
                {deleting && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
