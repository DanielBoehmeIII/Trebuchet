import { existsSync, readFileSync } from 'fs'
import { resolve } from 'path'
import { getAIProvider } from '../src/lib/ai'

function loadEnvFile(path: string) {
  if (!existsSync(path)) return
  const lines = readFileSync(path, 'utf8').split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)
    if (!match) continue
    const [, key, rawValue] = match
    if (process.env[key] !== undefined) continue
    process.env[key] = rawValue.trim().replace(/^['"]|['"]$/g, '')
  }
}

loadEnvFile(resolve(process.cwd(), '.env.local'))
loadEnvFile(resolve(process.cwd(), '.env'))

async function main() {
  const provider = getAIProvider()
  const result = await provider.generateStructured({
    task: 'healthcheck',
    systemPrompt: 'Reply with one short sentence confirming the model is available.',
    userInput: 'Confirm Trebuchet generation is ready.',
  })

  console.log(JSON.stringify({
    provider: provider.name(),
    model: provider.modelName(),
    available: provider.isAvailable() && !result.error,
    content: result.content,
    error: result.error,
  }, null, 2))

  if (result.error) process.exitCode = 1
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
