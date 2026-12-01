export function dashboardFor(role?: string): string {
  if (role?.toUpperCase() === 'ADMIN') return '/admin/dashboard'
  if (role?.toUpperCase() === 'INSTRUCTOR') return '/instructor/dashboard'
  return '/student/dashboard'
}
