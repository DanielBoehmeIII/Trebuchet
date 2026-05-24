// Trebuchet content script — v0.2.0
// Site-specific adapters, review overlay, application question detection
;(function () {
  'use strict'

  window.__trebuchetReady = true

  // ── Site detection ────────────────────────────────────────────────────────

  function detectSite() {
    const host = location.hostname.toLowerCase()
    if (host.includes('linkedin.com'))         return 'linkedin'
    if (host.includes('greenhouse.io'))        return 'greenhouse'
    if (host.includes('lever.co'))             return 'lever'
    if (host.includes('ashbyhq.com'))          return 'ashby'
    if (host.includes('workday.com'))          return 'workday'
    if (host.includes('joinhandshake.com'))    return 'handshake'
    if (host.includes('indeed.com'))           return 'indeed'
    if (host.includes('glassdoor.com'))        return 'glassdoor'
    if (host.includes('workable.com'))         return 'workable'
    return 'generic'
  }

  // ── Site-specific job extractors ──────────────────────────────────────────

  const ADAPTERS = {
    linkedin: {
      title:       () => cleanLine(qs('[data-test-id="job-title"], .t-24, h1')?.innerText),
      company:     () => cleanLine(qs('.job-details-jobs-unified-top-card__company-name a, .topcard__org-name-link')?.innerText),
      location:    () => cleanLine(qs('.job-details-jobs-unified-top-card__bullet, .topcard__flavor--bullet')?.innerText),
      description: () => qs('.jobs-description__content, .description__text')?.innerText ?? '',
      questions:   () => [],
    },
    greenhouse: {
      title:       () => cleanLine(qs('#header h1')?.innerText),
      company:     () => cleanLine(qs('#header .company-name')?.innerText),
      location:    () => cleanLine(qs('#header .location')?.innerText),
      description: () => qs('#content .job__description, #job_description')?.innerText ?? '',
      questions:   () => extractApplicationQuestions(),
    },
    lever: {
      title:       () => cleanLine(qs('.posting-headline h2')?.innerText),
      company:     () => cleanLine(qs('.main-header-logo img')?.getAttribute('alt') ?? ''),
      location:    () => cleanLine(qs('.posting-headline .sort-by-time')?.innerText),
      description: () => qs('.posting-description')?.innerText ?? '',
      questions:   () => extractApplicationQuestions(),
    },
    ashby: {
      title:       () => cleanLine(qs('h1[class*="JobPostingTitle"]')?.innerText),
      company:     () => cleanLine(qs('[class*="CompanyName"]')?.innerText),
      location:    () => cleanLine(qs('[class*="Location"]')?.innerText),
      description: () => qs('[class*="JobDescription"]')?.innerText ?? '',
      questions:   () => extractApplicationQuestions(),
    },
    workday: {
      title:       () => cleanLine(qs('[data-automation-id="jobPostingHeader"]')?.innerText),
      company:     () => cleanLine(qs('[data-automation-id="legalEntityName"]')?.innerText),
      location:    () => cleanLine(qs('[data-automation-id="locations"]')?.innerText),
      description: () => qs('[data-automation-id="job-posting-description"]')?.innerText ?? '',
      questions:   () => extractApplicationQuestions(),
    },
    handshake: {
      title:       () => cleanLine(qs('[data-hook="job-name"], h1')?.innerText),
      company:     () => cleanLine(qs('[data-hook="employer-name"], [class*="employer-name"]')?.innerText),
      location:    () => cleanLine(qs('[data-hook="job-location"], [class*="location"]')?.innerText),
      description: () => qs('[data-hook="job-description"], [class*="job-description"]')?.innerText ?? '',
      questions:   () => extractApplicationQuestions(),
    },
    indeed: {
      title:       () => cleanLine(qs('[data-testid="jobsearch-JobInfoHeader-title"]')?.innerText),
      company:     () => cleanLine(qs('[data-testid="inlineHeader-companyName"] a')?.innerText),
      location:    () => cleanLine(qs('[data-testid="job-location"]')?.innerText),
      description: () => qs('#jobDescriptionText, .jobsearch-jobDescriptionText')?.innerText ?? '',
      questions:   () => [],
    },
    glassdoor: {
      title:       () => cleanLine(qs('[data-test="job-title"]')?.innerText),
      company:     () => cleanLine(qs('[data-test="employer-name"]')?.innerText),
      location:    () => cleanLine(qs('[data-test="location"]')?.innerText),
      description: () => qs('[data-test="description"]')?.innerText ?? '',
      questions:   () => [],
    },
    workable: {
      title:       () => cleanLine(qs('h1.job-title')?.innerText),
      company:     () => cleanLine(qs('.company-name')?.innerText),
      location:    () => cleanLine(qs('[class*="location"]')?.innerText),
      description: () => qs('.job-description')?.innerText ?? '',
      questions:   () => extractApplicationQuestions(),
    },
    generic: {
      title:       () => probableTitle(),
      company:     () => probableCompany(),
      location:    () => probableLocation(document.body.innerText.slice(0, 2000)),
      description: () => extractGenericJobText(),
      questions:   () => extractApplicationQuestions(),
    },
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  function qs(selector) {
    for (const sel of selector.split(', ')) {
      const el = document.querySelector(sel.trim())
      if (el) return el
    }
    return null
  }

  function cleanLine(value) {
    return (value || '').replace(/\s+/g, ' ').trim()
  }

  function extractGenericJobText() {
    const selectors = [
      '[data-testid="job-description"]', '.job-description', '.job-details',
      '.job-view-layout', '#job-details', '.description__text',
      '.jobsearch-jobDescriptionText', '[class*="jobDescription"]',
      '[class*="job-description"]', 'article', 'main',
    ]
    let text = ''
    for (const sel of selectors) {
      const el = document.querySelector(sel)
      if (el && el.innerText?.length > 200) { text = el.innerText; break }
    }
    return (text || document.body.innerText).replace(/\s{3,}/g, '\n\n').trim().slice(0, 8000)
  }

  function probableTitle() {
    for (const sel of ['[data-testid*="job-title"]', '[class*="job-title"]', '[class*="jobTitle"]', 'h1']) {
      const text = cleanLine(document.querySelector(sel)?.innerText)
      if (text && text.length < 120) return text
    }
    return cleanLine(document.title.split('|')[0].split('-')[0]).slice(0, 120)
  }

  function probableCompany() {
    for (const sel of ['[data-testid*="company"]', '[class*="company-name"]', '[class*="companyName"]', 'a[href*="/company/"]']) {
      const text = cleanLine(document.querySelector(sel)?.innerText)
      if (text && text.length < 80) return text
    }
    const title = document.title.match(/\bat\s+([^|-]+)/i)
    return cleanLine(title?.[1] || location.hostname.replace(/^www\./, '')).slice(0, 80)
  }

  function probableLocation(text) {
    for (const sel of ['[data-testid*="location"]', '[class*="location"]', '[class*="job-location"]']) {
      const value = cleanLine(document.querySelector(sel)?.innerText)
      if (value && value.length < 100) return value
    }
    const match = text.match(/\b(Remote|Hybrid|New York(?:,\s*NY)?|NYC|San Francisco(?:,\s*CA)?|Seattle|Boston|Chicago|Austin|Los Angeles|London|Toronto)\b/i)
    return match?.[0] || ''
  }

  // ── Application question extraction ───────────────────────────────────────

  function extractApplicationQuestions() {
    const questions = []
    const inputs = Array.from(document.querySelectorAll('input[type="text"], input[type="number"], textarea, select'))

    for (const input of inputs) {
      const labelEl = input.id
        ? document.querySelector(`label[for="${input.id}"]`)
        : input.closest('label') || input.previousElementSibling

      const label = cleanLine(
        input.getAttribute('aria-label') ||
        input.getAttribute('placeholder') ||
        labelEl?.textContent ||
        input.getAttribute('name') ||
        ''
      )

      if (!label || label.length < 4) continue

      // Skip obvious safe-fill fields
      const safePatterns = /\b(name|email|phone|linkedin|github|website|url|location|city|zip|state)\b/i
      if (safePatterns.test(label)) continue

      // Skip very short labels that are clearly not questions
      if (label.length < 8 && !/\?/.test(label)) continue

      questions.push({
        label,
        type: input.tagName.toLowerCase(),
        inputType: input.getAttribute('type') ?? '',
        id: input.id || '',
        name: input.getAttribute('name') || '',
      })
    }

    return questions.slice(0, 20)
  }

  // ── Full job extraction ───────────────────────────────────────────────────

  function extractJobData() {
    const site   = detectSite()
    const adapter = ADAPTERS[site] || ADAPTERS.generic

    const title       = adapter.title()   || probableTitle()
    const company     = adapter.company() || probableCompany()
    const location    = adapter.location()
    const description = adapter.description().slice(0, 8000)
    const questions   = adapter.questions()
    const fields      = detectFormFields()

    return {
      site,
      title,
      company,
      location,
      description,
      url: window.location.href,
      pageTitle: document.title,
      questions,
      fields,
      hasForm: fields.length > 0,
      hasQuestions: questions.length > 0,
    }
  }

  // ── Form field detection ──────────────────────────────────────────────────

  function detectFormFields() {
    return Array.from(document.querySelectorAll('input, textarea, select'))
      .map(el => ({
        tag:         el.tagName.toLowerCase(),
        type:        el.getAttribute('type') ?? '',
        name:        el.getAttribute('name') ?? '',
        id:          el.getAttribute('id') ?? '',
        label:       (
          el.getAttribute('aria-label') ||
          el.getAttribute('placeholder') ||
          el.getAttribute('name') ||
          el.getAttribute('id') ||
          document.querySelector(`label[for="${el.id}"]`)?.textContent?.trim() ||
          ''
        ).toLowerCase(),
        placeholder: el.getAttribute('placeholder') ?? '',
      }))
      .filter(f => f.label || f.name)
  }

  // ── Safe autofill helpers ─────────────────────────────────────────────────

  function fillField(el, value) {
    if (!el || !value) return
    const nativeSetter =
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value') ||
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')
    if (nativeSetter?.set) nativeSetter.set.call(el, value)
    else el.value = value
    el.dispatchEvent(new Event('input',  { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }

  function computeSafeFills(profile) {
    const fills = []
    const inputs = Array.from(document.querySelectorAll('input, textarea'))

    for (const input of inputs) {
      const label = (
        input.getAttribute('aria-label') || input.getAttribute('placeholder') ||
        input.getAttribute('name') || input.getAttribute('id') || ''
      ).toLowerCase()

      if (!label) continue
      if (input.value && input.value.length > 0) continue

      let value = null
      if      (/first.?name/i.test(label) && profile.name)      value = profile.name.split(' ')[0]
      else if (/last.?name/i.test(label)  && profile.name)      value = profile.name.split(' ').slice(1).join(' ') || profile.name
      else if (/full.?name|your.?name/i.test(label) && profile.name) value = profile.name
      else if (/email/i.test(label)       && profile.email)     value = profile.email
      else if (/phone|mobile/i.test(label) && profile.phone)    value = profile.phone
      else if (/city|location|address/i.test(label) && profile.location) value = profile.location
      else if (/linkedin/i.test(label)    && profile.linkedin)  value = profile.linkedin
      else if (/github/i.test(label)      && profile.github)    value = profile.github
      else if (/portfolio|website|url/i.test(label) && profile.portfolio) value = profile.portfolio

      if (value) fills.push({ input, label, value })
    }
    return fills
  }

  // ── Review overlay ────────────────────────────────────────────────────────

  function showReviewOverlay(fills, onApprove, onCancel) {
    const existing = document.getElementById('trebuchet-review-overlay')
    if (existing) existing.remove()

    const overlay = document.createElement('div')
    overlay.id = 'trebuchet-review-overlay'
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:2147483647',
      'background:rgba(0,0,0,0.7)', 'display:flex', 'align-items:center', 'justify-content:center',
      'font-family:system-ui,sans-serif',
    ].join(';')

    const panel = document.createElement('div')
    panel.style.cssText = [
      'background:#1c1c1e', 'border:1px solid #3a3a3c', 'border-radius:12px',
      'padding:24px', 'max-width:520px', 'width:90vw', 'max-height:80vh',
      'overflow-y:auto', 'box-shadow:0 24px 48px rgba(0,0,0,0.6)',
    ].join(';')

    const rows = fills.map(f => `
      <tr>
        <td style="color:#8e8e93;font-size:12px;padding:4px 8px 4px 0">${escHtml(f.label)}</td>
        <td style="color:#f0f0f5;font-size:13px;font-weight:500;padding:4px 0">${escHtml(f.value)}</td>
      </tr>`).join('')

    panel.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px">
        <span style="color:#30d158;font-size:22px">⚡</span>
        <h3 style="color:#f0f0f5;font-size:16px;font-weight:600;margin:0">Review Trebuchet Autofill</h3>
      </div>
      <p style="color:#8e8e93;font-size:13px;margin:0 0 16px">
        These fields will be filled. <strong style="color:#ffd60a">Review carefully before submitting.</strong>
        Trebuchet never auto-submits.
      </p>
      <table style="width:100%;border-collapse:collapse;margin-bottom:20px">${rows}</table>
      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button id="treb-cancel" style="
          background:#2c2c2e;border:1px solid #3a3a3c;color:#ebebf5;
          padding:8px 16px;border-radius:8px;cursor:pointer;font-size:14px">Cancel</button>
        <button id="treb-approve" style="
          background:#30d158;border:none;color:#000;font-weight:600;
          padding:8px 16px;border-radius:8px;cursor:pointer;font-size:14px">Fill ${fills.length} field${fills.length !== 1 ? 's' : ''}</button>
      </div>
    `

    overlay.appendChild(panel)
    document.body.appendChild(overlay)

    panel.querySelector('#treb-approve').addEventListener('click', () => {
      overlay.remove()
      onApprove()
    })
    panel.querySelector('#treb-cancel').addEventListener('click', () => {
      overlay.remove()
      onCancel()
    })
    overlay.addEventListener('click', e => {
      if (e.target === overlay) { overlay.remove(); onCancel() }
    })
  }

  function escHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  }

  function showWarningBanner(count) {
    const existing = document.getElementById('trebuchet-banner')
    if (existing) existing.remove()
    const banner = document.createElement('div')
    banner.id = 'trebuchet-banner'
    banner.style.cssText = [
      'position:fixed','bottom:16px','right:16px','z-index:999999',
      'background:#1a2e1a','border:1px solid #22c55e','border-radius:8px',
      'padding:12px 16px','max-width:320px','font-family:system-ui,sans-serif',
      'box-shadow:0 4px 24px rgba(0,0,0,0.5)',
    ].join(';')
    banner.innerHTML = `
      <div style="display:flex;align-items:flex-start;gap:8px">
        <span style="color:#22c55e;font-size:18px;line-height:1">⚡</span>
        <div>
          <div style="color:#4ade80;font-weight:600;font-size:13px;margin-bottom:4px">Filled ${count} field${count !== 1 ? 's' : ''}</div>
          <div style="color:#86efac;font-size:12px;line-height:1.4"><strong style="color:#fde047">Review everything before submitting.</strong> Trebuchet never auto-submits.</div>
        </div>
        <button onclick="this.parentElement.parentElement.remove()" style="background:none;border:none;color:#4ade80;cursor:pointer;font-size:16px;line-height:1;margin-left:8px">×</button>
      </div>`
    document.body.appendChild(banner)
    setTimeout(() => banner?.remove(), 7000)
  }

  // ── Message listener ──────────────────────────────────────────────────────

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {

    if (message.type === 'EXTRACT_JOB') {
      sendResponse(extractJobData())
      return true
    }

    if (message.type === 'AUTOFILL') {
      const profile = message.profile
      if (!profile) { sendResponse({ error: 'No profile provided' }); return true }

      const fills = computeSafeFills(profile)
      if (fills.length === 0) {
        sendResponse({ filled: 0 })
        return true
      }

      showReviewOverlay(
        fills,
        () => {
          let filled = 0
          for (const { input, value } of fills) {
            fillField(input, value)
            filled++
          }
          showWarningBanner(filled)
          sendResponse({ filled })
        },
        () => sendResponse({ filled: 0, cancelled: true })
      )
      return true  // keep channel open for async
    }

    if (message.type === 'DETECT_QUESTIONS') {
      const data = extractJobData()
      sendResponse({ questions: data.questions, site: data.site })
      return true
    }
  })

  // Signal ready
  chrome.runtime.sendMessage({ type: 'CONTENT_READY', url: window.location.href, site: detectSite() }).catch(() => {})
})()
