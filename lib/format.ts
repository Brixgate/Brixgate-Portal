// Formatting for the rebuilt screens: ₦ for NGN, $ for USD, dates in WAT.

const WAT = 'Africa/Lagos'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SYMBOL: Record<string, string> = { NGN: '₦', USD: '$' }

export function money(amount: number, currency = 'NGN'): string {
  const symbol = SYMBOL[currency] ?? `${currency} `
  const digits = currency === 'USD' && amount % 1 !== 0 ? 2 : 0
  return `${symbol}${amount.toLocaleString('en-NG', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

/** ₦1.94m, ₦250k, $2,340 — for summary figures only. */
export function moneyShort(amount: number, currency = 'NGN'): string {
  const symbol = SYMBOL[currency] ?? `${currency} `
  if (Math.abs(amount) >= 1_000_000) return `${symbol}${trim(amount / 1_000_000)}m`
  if (currency === 'NGN' && Math.abs(amount) >= 100_000) return `${symbol}${trim(amount / 1_000)}k`
  return money(amount, currency)
}

/** 1.5 → "1.5", 2.35 → "2.35", 300 → "300" (only zeros after a decimal point are dropped). */
function trim(n: number): string {
  const fixed = n.toFixed(n >= 100 ? 0 : 2)
  return fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed
}

/** Sums of several currencies as one line: "₦2.35m + $180". */
export function moneyMix(totals: Record<string, number>, short = true): string {
  const parts = Object.entries(totals)
    .filter(([, v]) => v > 0)
    .sort(([a], [b]) => (a === 'NGN' ? -1 : b === 'NGN' ? 1 : a.localeCompare(b)))
    .map(([cur, v]) => (short ? moneyShort(v, cur) : money(v, cur)))
  return parts.length ? parts.join(' + ') : money(0)
}

function parts(iso: string) {
  const d = new Date(iso)
  const get = (o: Intl.DateTimeFormatOptions) => d.toLocaleString('en-GB', { timeZone: WAT, ...o })
  return {
    weekday: get({ weekday: 'short' }),
    day: get({ day: 'numeric' }),
    month: MONTHS[Number(get({ month: 'numeric' })) - 1],
    year: get({ year: 'numeric' }),
    time: get({ hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase(),
  }
}

/** "Mon 2 Nov 2026" */
export function dateWAT(iso: string, { weekday = true, year = true } = {}): string {
  const p = parts(iso)
  return [weekday ? p.weekday : '', p.day, p.month, year ? p.year : ''].filter(Boolean).join(' ')
}

/** "Mon 2 Nov 2026, 7:00 PM WAT" */
export function dateTimeWAT(iso: string): string {
  return `${dateWAT(iso)}, ${parts(iso).time} WAT`
}

/** Hour of the day in Lagos, 0–23. */
export function hourWAT(date = new Date()): number {
  return Number(date.toLocaleString('en-GB', { timeZone: WAT, hour: 'numeric', hour12: false })) % 24
}
