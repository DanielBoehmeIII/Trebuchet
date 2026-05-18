import { parseJobDescription } from './parser'
import type { ParsedJob } from './parser'

export interface ScrapeResult {
  success: boolean
  text?: string
  parsed?: ParsedJob
  error?: string
  extractionMethod: 'url_fetch' | 'extension' | 'paste' | 'mock_search'
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s{3,}/g, '\n\n')
    .trim()
}

function extractJobBlock(html: string): string {
  // Try to pull out the most job-relevant section
  const markers = [
    /<article[^>]*>([\s\S]*?)<\/article>/i,
    /<main[^>]*>([\s\S]*?)<\/main>/i,
    /class="[^"]*(?:job-description|jobDescription|description)[^"]*"[^>]*>([\s\S]{200,8000}?)<\/div>/i,
    /id="[^"]*(?:job-description|job_description)[^"]*"[^>]*>([\s\S]{200,8000}?)<\/div>/i,
  ]
  for (const m of markers) {
    const match = html.match(m)
    if (match?.[1] && match[1].length > 300) {
      return stripHtml(match[1])
    }
  }
  return stripHtml(html).slice(0, 8000)
}

export async function scrapeJobFromUrl(url: string): Promise<ScrapeResult> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12000)

    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: controller.signal,
      redirect: 'follow',
    })

    clearTimeout(timeout)

    if (!res.ok) {
      return { success: false, error: `HTTP ${res.status}: ${res.statusText}`, extractionMethod: 'url_fetch' }
    }

    const html = await res.text()
    if (!html || html.length < 100) {
      return { success: false, error: 'Empty response', extractionMethod: 'url_fetch' }
    }

    const text = extractJobBlock(html)
    if (text.length < 100) {
      return { success: false, error: 'Could not extract text from page', extractionMethod: 'url_fetch' }
    }

    const parsed = parseJobDescription(text, url)
    return { success: true, text, parsed, extractionMethod: 'url_fetch' }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.includes('abort') || msg.includes('timeout')) {
      return { success: false, error: 'Page took too long to load (>12s)', extractionMethod: 'url_fetch' }
    }
    if (msg.includes('CORS') || msg.includes('blocked')) {
      return { success: false, error: 'Page blocked direct fetching — try the Chrome extension instead', extractionMethod: 'url_fetch' }
    }
    return { success: false, error: msg, extractionMethod: 'url_fetch' }
  }
}
