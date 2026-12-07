// Where to go after signing in. The middleware sends signed-out users to /login?next=/path
// (older links use ?redirect=). Only paths inside the portal are allowed, never another site.
export function returnPath(params: { get(name: string): string | null } | null): string | null {
  const target = params?.get('next') ?? params?.get('redirect') ?? null
  if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) return null
  if (target === '/login' || target.startsWith('/login?')) return null
  return target
}
