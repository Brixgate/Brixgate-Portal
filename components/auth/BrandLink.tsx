import Image from 'next/image'
import Link from 'next/link'

export function BrandLink() {
  return (
    <Link href="/login" aria-label="Brixgate sign in" className="inline-flex items-center gap-2.5 self-start rounded-sm text-ink">
      <Image src="/images/Logo red.png" alt="" width={22} height={26} className="h-[26px] w-[22px] object-contain" priority />
      <span className="font-display text-[17px] leading-5 font-bold tracking-[-0.02em]">Brixgate</span>
    </Link>
  )
}
