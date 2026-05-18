import { existsSync, mkdirSync } from 'fs'
import { join } from 'path'

export const STORAGE_ROOT = join(process.cwd(), 'storage')
export const UPLOADS_DIR = join(STORAGE_ROOT, 'uploads')
export const GENERATED_DIR = join(STORAGE_ROOT, 'generated')

export function ensureStorageDirs() {
  for (const dir of [STORAGE_ROOT, UPLOADS_DIR, GENERATED_DIR]) {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  }
}

export function uploadPath(filename: string) {
  ensureStorageDirs()
  return join(UPLOADS_DIR, filename)
}

export function generatedPath(filename: string) {
  ensureStorageDirs()
  return join(GENERATED_DIR, filename)
}
