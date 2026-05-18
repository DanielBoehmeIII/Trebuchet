// Trebuchet content script
// Extracts job text from the current page and provides safe autofill

;(function () {
  'use strict'

  // --- Job text extraction ---
  function extractJobText() {
    const selectors = [
      '[data-testid="job-description"]',
      '.job-description',
      '.job-details',
      '.job-view-layout',
      '#job-details',
      '.description__text',
      '.jobsearch-jobDescriptionText',
      '[class*="jobDescription"]',
      '[class*="job-description"]',
      'article',
      'main',
    ]

    let text = ''
    for (const sel of selectors) {
      const el = document.querySelector(sel)
      if (el && el.innerText?.length > 200) {
        text = el.innerText
        break
      }
    }

    if (!text) {
      text = document.body.innerText
    }

    // Clean up
    return text.replace(/\s{3,}/g, '\n\n').trim().slice(0, 8000)
  }

  function cleanLine(value) {
    return (value || '').replace(/\s+/g, ' ').trim()
  }

  function probableTitle() {
    const selectors = [
      '[data-testid*="job-title"]',
      '[class*="job-title"]',
      '[class*="jobTitle"]',
      'h1',
    ]
    for (const sel of selectors) {
      const text = cleanLine(document.querySelector(sel)?.innerText)
      if (text && text.length < 120) return text
    }
    return cleanLine(document.title.split('|')[0].split('-')[0]).slice(0, 120)
  }

  function probableCompany() {
    const selectors = [
      '[data-testid*="company"]',
      '[class*="company-name"]',
      '[class*="companyName"]',
      'a[href*="/company/"]',
      'a[href*="/companies/"]',
    ]
    for (const sel of selectors) {
      const text = cleanLine(document.querySelector(sel)?.innerText)
      if (text && text.length < 80) return text
    }
    const title = document.title.match(/\bat\s+([^|-]+)/i)
    return cleanLine(title?.[1] || location.hostname.replace(/^www\./, '')).slice(0, 80)
  }

  function probableLocation(text) {
    const selectors = [
      '[data-testid*="location"]',
      '[class*="location"]',
      '[class*="job-location"]',
    ]
    for (const sel of selectors) {
      const value = cleanLine(document.querySelector(sel)?.innerText)
      if (value && value.length < 100) return value
    }
    const match = text.match(/\b(Remote|Hybrid|New York(?:, NY)?|NYC|San Francisco(?:, CA)?|Seattle|Boston|Chicago|Austin|Los Angeles|London|Toronto)\b/i)
    return match?.[0] || ''
  }

  // --- Form field detection ---
  function detectFormFields() {
    const inputs = Array.from(document.querySelectorAll('input, textarea, select'))
    return inputs.map(el => {
      const label = el.getAttribute('aria-label') ||
        el.getAttribute('placeholder') ||
        el.getAttribute('name') ||
        el.getAttribute('id') ||
        document.querySelector(`label[for="${el.id}"]`)?.textContent?.trim() ||
        ''
      return {
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type') ?? '',
        name: el.getAttribute('name') ?? '',
        id: el.getAttribute('id') ?? '',
        label: label.toLowerCase(),
        placeholder: el.getAttribute('placeholder') ?? '',
      }
    }).filter(f => f.label || f.name)
  }

  // --- Safe autofill ---
  function fillField(el, value) {
    if (!el || !value) return
    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value') ||
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')
    if (nativeSetter?.set) {
      nativeSetter.set.call(el, value)
    } else {
      el.value = value
    }
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }

  function isSafeField(field) {
    const safePatterns = [
      /\bfirst.?name\b/i, /\blast.?name\b/i, /\bfull.?name\b/i,
      /\bemail\b/i, /\bphone\b/i, /\bmobile\b/i,
      /\bcity\b/i, /\bstate\b/i, /\bcountry\b/i, /\bzip\b/i, /\blocation\b/i,
      /\blinkedin\b/i, /\bgithub\b/i, /\bportfolio\b/i, /\bwebsite\b/i, /\burl\b/i,
    ]
    const label = field.label + ' ' + field.name + ' ' + field.placeholder
    return safePatterns.some(p => p.test(label))
  }

  function autofillSafeFields(profile) {
    const inputs = Array.from(document.querySelectorAll('input, textarea'))
    let filled = 0

    for (const input of inputs) {
      const label = (
        input.getAttribute('aria-label') || input.getAttribute('placeholder') ||
        input.getAttribute('name') || input.getAttribute('id') || ''
      ).toLowerCase()

      if (!label) continue
      if (input.value && input.value.length > 0) continue // don't overwrite existing

      let value = null
      if (/first.?name/i.test(label) && profile.name) {
        value = profile.name.split(' ')[0]
      } else if (/last.?name/i.test(label) && profile.name) {
        value = profile.name.split(' ').slice(1).join(' ') || profile.name
      } else if (/full.?name|your.?name/i.test(label) && profile.name) {
        value = profile.name
      } else if (/email/i.test(label) && profile.email) {
        value = profile.email
      } else if (/phone|mobile/i.test(label) && profile.phone) {
        value = profile.phone
      } else if (/city|location|address/i.test(label) && profile.location) {
        value = profile.location
      } else if (/linkedin/i.test(label) && profile.linkedin) {
        value = profile.linkedin
      } else if (/github/i.test(label) && profile.github) {
        value = profile.github
      } else if (/portfolio|website|url/i.test(label) && profile.portfolio) {
        value = profile.portfolio
      }

      if (value) {
        fillField(input, value)
        filled++
      }
    }

    return filled
  }

  // --- Show warning banner ---
  function showWarningBanner() {
    if (document.getElementById('trebuchet-banner')) return
    const banner = document.createElement('div')
    banner.id = 'trebuchet-banner'
    banner.style.cssText = [
      'position:fixed', 'bottom:16px', 'right:16px', 'z-index:999999',
      'background:#1a2e1a', 'border:1px solid #22c55e', 'border-radius:8px',
      'padding:12px 16px', 'max-width:320px', 'font-family:system-ui,sans-serif',
      'box-shadow:0 4px 24px rgba(0,0,0,0.5)',
    ].join(';')

    banner.innerHTML = `
      <div style="display:flex;align-items:flex-start;gap:8px">
        <span style="color:#22c55e;font-size:18px;line-height:1">⚡</span>
        <div>
          <div style="color:#4ade80;font-weight:600;font-size:13px;margin-bottom:4px">Trebuchet autofill active</div>
          <div style="color:#86efac;font-size:12px;line-height:1.4">Safe fields filled. <strong style="color:#fde047">Review everything before submitting.</strong> Trebuchet never auto-submits.</div>
        </div>
        <button onclick="this.parentElement.parentElement.remove()" style="background:none;border:none;color:#4ade80;cursor:pointer;font-size:16px;line-height:1;margin-left:8px">×</button>
      </div>
    `
    document.body.appendChild(banner)
    setTimeout(() => banner.remove(), 6000)
  }

  // --- Message listener ---
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'EXTRACT_JOB') {
      const text = extractJobText()
      const fields = detectFormFields()
      const selectedText = cleanLine(window.getSelection()?.toString()).slice(0, 8000)
      sendResponse({
        text,
        selectedText,
        url: window.location.href,
        title: document.title,
        probableTitle: probableTitle(),
        probableCompany: probableCompany(),
        probableLocation: probableLocation(text),
        fields,
        hasForm: fields.length > 0,
      })
      return true
    }

    if (message.type === 'AUTOFILL') {
      const profile = message.profile
      if (!profile) { sendResponse({ error: 'No profile provided' }); return true }
      const count = autofillSafeFields(profile)
      if (count > 0) showWarningBanner()
      sendResponse({ filled: count })
      return true
    }
  })

  // Signal ready
  chrome.runtime.sendMessage({ type: 'CONTENT_READY', url: window.location.href }).catch(() => {})
})()
