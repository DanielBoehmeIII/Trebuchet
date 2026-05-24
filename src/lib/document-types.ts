export const DOCUMENT_TYPE_RESUME = 'resume'
export const DOCUMENT_TYPE_COVER_LETTER = 'COVER_LETTER'
export const LEGACY_DOCUMENT_TYPE_COVER_LETTER = 'cover_letter'

export const DOCUMENT_TYPE_PROJECT_NOTE = 'project_note'
export const DOCUMENT_TYPE_EVIDENCE_NOTE = 'evidence_note'

export function normalizeDocumentType(type: unknown): string {
  const value = String(type ?? DOCUMENT_TYPE_RESUME).trim()
  const normalized = value.toLowerCase().replace(/[\s-]+/g, '_')

  if (
    normalized === 'cover' ||
    normalized === 'coverletter' ||
    normalized === 'cover_letter' ||
    normalized === 'cover_letter_template'
  ) {
    return DOCUMENT_TYPE_COVER_LETTER
  }
  if (normalized === 'cv' || normalized === 'resume') return DOCUMENT_TYPE_RESUME
  if (normalized === DOCUMENT_TYPE_PROJECT_NOTE) return DOCUMENT_TYPE_PROJECT_NOTE
  if (normalized === DOCUMENT_TYPE_EVIDENCE_NOTE) return DOCUMENT_TYPE_EVIDENCE_NOTE
  return DOCUMENT_TYPE_RESUME
}

export function isResumeDocumentType(type: string | null | undefined): boolean {
  return type === DOCUMENT_TYPE_RESUME
}

export function isCoverLetterDocumentType(type: string | null | undefined): boolean {
  return type === DOCUMENT_TYPE_COVER_LETTER || type === LEGACY_DOCUMENT_TYPE_COVER_LETTER
}

export function documentTypeFilter(type: string | null | undefined): { type: string } | { type: { in: string[] } } | undefined {
  if (!type) return undefined
  const normalized = normalizeDocumentType(type)
  if (normalized === DOCUMENT_TYPE_COVER_LETTER) {
    return { type: { in: [DOCUMENT_TYPE_COVER_LETTER, LEGACY_DOCUMENT_TYPE_COVER_LETTER] } }
  }
  return { type: normalized }
}
