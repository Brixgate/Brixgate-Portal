import Image from 'next/image'
import { VideoCamera } from '@phosphor-icons/react/dist/ssr'
import { LearningNetwork } from '@/components/auth/LearningNetwork'
import { ShowcaseProgress } from '@/components/auth/ShowcaseProgress'

// Sample class shown as decoration (hidden from screen readers).
const FACES = ['TB', 'FA', 'KO', 'HB']

const CARD = 'animate-float rounded-[14px] border border-rail-border bg-rail-hover px-4 py-3.5 shadow-dialog'

export function SignInShowcase() {
  return (
    <aside className="hidden min-w-0 flex-[1.15_1_560px] p-4 lg:flex">
      <div className="relative min-h-[720px] flex-1 overflow-hidden rounded-[20px] bg-rail text-rail-ink">
        <LearningNetwork className="absolute inset-0 block size-full" />

        <div className="absolute inset-x-10 top-10 z-10 max-w-[460px] xl:inset-x-14 xl:top-14">
          <h2 className="font-display text-[34px] leading-10 font-bold tracking-[-0.035em] text-balance text-rail-ink xl:text-[40px] xl:leading-[46px]">
            The next generation of AI practitioners starts here.
          </h2>
          <p className="mt-4 max-w-[400px] text-[15px] leading-6 text-rail-ink-muted">
            Your live sessions, resources, payments and certificate, in one place.
          </p>
        </div>

        <div aria-hidden className="absolute -right-10 -bottom-[60px] size-[440px] rounded-full bg-rail-hover" />
        <Image
          src="/images/bag lady.png"
          alt="A Brixgate learner with headphones and a notebook"
          width={844}
          height={1072}
          sizes="(min-width: 1024px) 420px, 1px"
          priority
          className="animate-photo absolute right-0 bottom-0 h-[66%] max-h-[580px] w-auto max-w-[62%] object-contain object-right-bottom"
        />

        <div aria-hidden className="absolute bottom-10 left-10 grid w-[300px] gap-3.5 xl:bottom-14 xl:left-14 xl:w-[332px]">
          <div className={`${CARD} [animation-delay:-1.5s]`}>
            <div className="flex items-center gap-2 text-xs leading-4 text-rail-ink-muted">
              <span className="relative size-2 shrink-0 rounded-full bg-brand">
                <span className="animate-live-ping absolute inset-0 rounded-full bg-brand" />
              </span>
              Live now · 7:00 PM WAT
            </div>
            <p className="mt-1.5 font-display text-sm leading-5 font-semibold">Chain-of-thought prompting</p>
            <div className="mt-2.5 flex items-center justify-between">
              <span className="flex pl-1">
                {FACES.map((initials) => (
                  <span
                    key={initials}
                    className="-ml-1 grid size-6 place-items-center rounded-full bg-rail-border text-[10px] font-semibold ring-2 ring-rail-hover"
                  >
                    {initials}
                  </span>
                ))}
                <span className="ml-2 text-xs leading-6 text-rail-ink-muted">+38 in class</span>
              </span>
              <span className="inline-flex h-7 items-center gap-1.5 rounded-md bg-brand-strong px-2.5 text-xs font-medium text-ink-inverse">
                <VideoCamera size={16} />
                Join
              </span>
            </div>
          </div>

          <div className={`${CARD} [animation-delay:-4s]`}>
            <ShowcaseProgress />
          </div>
        </div>
      </div>
    </aside>
  )
}
