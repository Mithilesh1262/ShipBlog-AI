export function formatDate(value) {
  if (!value) return 'Recently'
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' })
    .format(new Date(value))
}

export const currentYear = new Date().getFullYear()
