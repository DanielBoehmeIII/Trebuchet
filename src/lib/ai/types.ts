export interface GenerateRequest {
  task: string
  systemPrompt: string
  userInput: string
  schema?: Record<string, unknown>
}

export interface GenerateResponse {
  content: string
  parsed?: unknown
  error?: string
  provider: string
}

export interface AIProvider {
  generateStructured(req: GenerateRequest): Promise<GenerateResponse>
  isAvailable(): boolean
  name(): string
  modelName(): string
}

export interface GenerationData {
  job: {
    title: string
    company: string
    location?: string | null
    employmentType?: string | null
    requirements: string[]
    keywords: string[]
    compensation?: string | null
    description?: string
  }
  profile: {
    name: string
    email: string
    location: string
    targetRoles: string[]
    preferredJobTypes: string[]
    summary?: string
    linkedin?: string
    github?: string
    portfolio?: string
  }
  resume: {
    name: string
    rawText: string
    skills: string[]
    targetCluster: string
  }
  evidence: Array<{
    type: string
    title: string
    description: string
    skills: string[]
    proofUrl?: string | null
  }>
}
