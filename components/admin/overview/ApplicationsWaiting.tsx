import Link from 'next/link'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { SectionCard, SectionEmpty, SectionError, SectionLoading } from '@/components/shared/SectionCard'
import { type useWaitingApplications } from '@/lib/admin/overview'
import { dateWAT } from '@/lib/format'

interface Row { key: string; name: string; detail: string; when: string; href: string }

export function ApplicationsWaiting({ query }: { query: ReturnType<typeof useWaitingApplications> }) {
  const { data, isPending, isError, refetch } = query
  const total = (data?.expertTotal ?? 0) + (data?.teamTotal ?? 0)

  const rows: Row[] = data
    ? [
        ...data.experts.map((a) => ({
          key: `e${a.id}`,
          name: `${a.first_name} ${a.last_name}`.trim(),
          detail: `Wants to teach · ${a.primary_field}`,
          when: a.created_at,
          href: `/admin/expert-applications/${a.id}`,
        })),
        ...data.teams.map((r) => ({
          key: `t${r.id}`,
          name: r.organization_name,
          detail: `Team · ${/[a-z]/i.test(r.team_size) ? r.team_size : `${r.team_size} people`}`,
          when: r.created_at,
          href: `/admin/organization-requests/${r.id}`,
        })),
      ]
        .sort((a, b) => b.when.localeCompare(a.when))
        .slice(0, 5)
    : []

  return (
    <SectionCard
      title="Applications waiting"
      description={data ? `${total} to review · ${data.expertTotal} experts, ${data.teamTotal} teams` : 'Experts and teams waiting for a decision'}
      action={<Link href="/admin/expert-applications" className="text-[13px] font-medium text-ink underline-offset-4 hover:underline">Open queue</Link>}
    >
      {isPending ? <SectionLoading rows={4} /> : isError ? <SectionError what="applications" onRetry={() => refetch()} /> : !rows.length ? (
        <SectionEmpty>Nothing waiting. New expert applications and team requests show here.</SectionEmpty>
      ) : (
        <ul>
          {rows.map((r) => (
            <li key={r.key} className="border-b border-border-subtle last:border-b-0">
              <Link href={r.href} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-subtle">
                <PersonAvatar name={r.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{r.name}</span>
                  <span className="block truncate text-xs text-ink-tertiary">{r.detail}</span>
                </span>
                <span className="text-xs whitespace-nowrap text-ink-tertiary">{dateWAT(r.when, { year: false })}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}
