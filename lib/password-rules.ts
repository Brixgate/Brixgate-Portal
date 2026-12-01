// The password rule used everywhere a password is set.
export const PASSWORD_RULES = [
  { key: 'length', label: 'At least 8 characters', error: 'Password must be at least 8 characters.', test: (p: string) => p.length >= 8 },
  { key: 'uppercase', label: 'One uppercase letter', error: 'Password must contain an uppercase letter.', test: (p: string) => /[A-Z]/.test(p) },
  { key: 'special', label: 'One number or special character', error: 'Password must contain a number or special character.', test: (p: string) => /[0-9!@#$%^&*]/.test(p) },
] as const

export function passwordError(password: string): string | undefined {
  if (!password) return 'Password is required.'
  return PASSWORD_RULES.find((rule) => !rule.test(password))?.error
}
