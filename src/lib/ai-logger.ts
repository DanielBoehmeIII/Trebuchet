export interface AICallLogParams {
  task: string
  provider: string
  model: string
  contextFields: string[]
  outputLength: number
  validationIssues?: string[]
}

export function logAICall(params: AICallLogParams): void {
  if (process.env.NODE_ENV !== 'development') return
  const issueStr = (params.validationIssues?.length ?? 0) > 0
    ? ` | validation: ${params.validationIssues!.length} issue(s) — ${params.validationIssues!.slice(0, 3).join('; ')}`
    : ' | validation: clean'
  console.log(
    `[Trebuchet AI] task=${params.task}` +
    ` provider=${params.provider}/${params.model}` +
    ` context=[${params.contextFields.join(', ')}]` +
    ` output=${params.outputLength} chars${issueStr}`
  )
}

export function buildContextFieldList(args: {
  hasProfile: boolean
  hasResume: boolean
  hasCoverTemplate: boolean
  evidenceCount: number
  hasRankedProjects: boolean
  hasVoiceProfile: boolean
  hasStyleProfile: boolean
  hasContact: boolean
}): string[] {
  const fields: string[] = []
  if (args.hasProfile)       fields.push('profile')
  if (args.hasResume)        fields.push('resume')
  if (args.hasCoverTemplate) fields.push('coverTemplate')
  if (args.evidenceCount > 0) fields.push(`evidence(${args.evidenceCount})`)
  if (args.hasRankedProjects) fields.push('rankedProjects')
  if (args.hasVoiceProfile)  fields.push('voiceProfile')
  if (args.hasStyleProfile)  fields.push('styleProfile')
  if (args.hasContact)       fields.push('contact')
  return fields
}
