const LOCATION_ALIASES: Record<string, string[]> = {
  remote: ['remote', 'work from home', 'wfh', 'anywhere'],
  'new york': ['new york', 'new york ny', 'nyc', 'new york city', 'manhattan', 'brooklyn'],
  'new york, ny': ['new york', 'new york ny', 'nyc', 'new york city', 'manhattan', 'brooklyn'],
  nyc: ['new york', 'new york ny', 'nyc', 'new york city', 'manhattan', 'brooklyn'],
  hoboken: ['hoboken', 'hoboken nj', 'jersey city', 'new york metro', 'nyc metro'],
  'united states': ['united states', 'usa', 'us', 'u.s.', 'u.s.a.'],
  usa: ['united states', 'usa', 'us', 'u.s.', 'u.s.a.'],
  us: ['united states', 'usa', 'us', 'u.s.', 'u.s.a.'],
}

export function normalizeLocation(value: string | null | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/\bny\b/g, 'new york')
    .replace(/\bnj\b/g, 'new jersey')
    .replace(/\bu\.s\.a?\b/g, 'united states')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function locationTokens(value: string | null | undefined): string[] {
  const normalized = normalizeLocation(value)
  if (!normalized) return []

  const tokens = new Set<string>([normalized])
  for (const [key, aliases] of Object.entries(LOCATION_ALIASES)) {
    const normalizedKey = normalizeLocation(key)
    const normalizedAliases = aliases.map(normalizeLocation)
    if (normalized === normalizedKey || normalizedAliases.includes(normalized)) {
      normalizedAliases.forEach(alias => tokens.add(alias))
      tokens.add(normalizedKey)
    }
  }

  if (normalized.includes('remote')) tokens.add('remote')
  if (normalized.includes('new york city') || normalized.includes('nyc')) {
    LOCATION_ALIASES.nyc.forEach(alias => tokens.add(normalizeLocation(alias)))
  }

  return Array.from(tokens).filter(Boolean)
}

export function locationMatches(jobLocation: string | null | undefined, searchLocation: string | null | undefined): boolean {
  const jobTokens = locationTokens(jobLocation)
  const searchTokens = locationTokens(searchLocation)
  if (searchTokens.length === 0) return true
  if (jobTokens.length === 0) return false
  if (searchTokens.some(token => ['united states', 'usa', 'us', 'u s', 'u s a'].includes(token))) return true

  return searchTokens.some(searchToken =>
    jobTokens.some(jobToken =>
      jobToken.includes(searchToken) ||
      searchToken.includes(jobToken) ||
      jobToken.split(' ').some(part => part.length > 3 && searchToken.includes(part))
    )
  )
}
