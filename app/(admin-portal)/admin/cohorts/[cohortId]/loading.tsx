import { Skeleton } from '@/components/ui/skeleton'

export default function CohortDetailLoading() {
  return (
    <div className="grid gap-5 px-8 pt-6" aria-busy="true" aria-label="Loading cohort">
      <Skeleton className="h-9 w-80" />
      <Skeleton className="h-4 w-64" />
      <div className="flex gap-6">{[72, 80, 84, 96].map((w) => <Skeleton key={w} className="h-5" style={{ width: w }} />)}</div>
      <Skeleton className="h-64 w-full rounded-lg" />
    </div>
  )
}
