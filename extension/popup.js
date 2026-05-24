// Trebuchet popup script — v0.2.0
;(function () {
  'use strict'

  const DEFAULT_APP_URL = 'http://localhost:3000'

  let currentTab = null
  let extractedJob = null
  let savedJobId = null
  let profile = null
  let appUrl = DEFAULT_APP_URL

  function getAppUrl() {
    return new Promise(resolve => {
      chrome.storage.sync.get(['appUrl'], result => {
        appUrl = result.appUrl || DEFAULT_APP_URL
        resolve(appUrl)
      })
    })
  }

  function setStatus(msg, type = 'info') {
    const bar = document.getElementById('status-bar')
    if (!msg) { bar.innerHTML = ''; return }
    bar.innerHTML = `<div class="section"><div class="status status-${type}">${msg}</div></div>`
  }

  function setPageStatus(msg) {
    document.getElementById('page-status').textContent = msg
  }

  function scoreClass(s) {
    if (s >= 70) return 'score-high'
    if (s >= 45) return 'score-mid'
    return 'score-low'
  }

  function showSection(id, show) {
    const el = document.getElementById(id)
    if (el) el.style.display = show ? '' : 'none'
  }

  function esc(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
  }

  async function init() {
    const url = await getAppUrl()
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    currentTab = tab

    if (!tab?.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
      setPageStatus('Not a job page')
      showSection('no-job-section', true)
      return
    }

    setPageStatus('Scanning page…')

    // Load profile in background
    chrome.runtime.sendMessage({ type: 'GET_PROFILE' }, (resp) => {
      if (resp && !resp.error) profile = resp
    })

    // Inject content script if not already there
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => typeof chrome !== 'undefined' && window.__trebuchetReady,
      })

      chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_JOB' }, (resp) => {
        if (chrome.runtime.lastError || !resp) {
          chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['content.js'],
          }).then(() => {
            setTimeout(() => {
              chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_JOB' }, handleExtraction)
            }, 300)
          }).catch(() => {
            setPageStatus('Cannot access this page')
            showSection('no-job-section', true)
          })
          return
        }
        handleExtraction(resp)
      })
    } catch {
      setPageStatus('Cannot access this page')
      showSection('no-job-section', true)
    }
  }

  function handleExtraction(resp) {
    if (!resp) {
      setPageStatus('Could not read page')
      showSection('no-job-section', true)
      return
    }

    extractedJob = resp

    // Support both new (description) and legacy (text) field names
    const bodyText = resp.description || resp.text || ''
    if (!bodyText || bodyText.length < 100) {
      setPageStatus('No job found on this page')
      showSection('no-job-section', true)
      return
    }

    const title   = resp.title || resp.probableTitle || 'Unknown Role'
    const company = resp.company || resp.probableCompany || new URL(resp.url).hostname.replace('www.', '') || ''
    const site    = resp.site

    document.getElementById('detected-title').textContent = title.slice(0, 60)
    document.getElementById('detected-company').textContent = company.slice(0, 50)

    if (site && site !== 'generic') {
      const badge = document.getElementById('detected-site')
      badge.textContent = site
      badge.style.display = ''
    }

    setPageStatus('Job page detected')
    showSection('job-section', true)
    showSection('kit-section', true)

    // Show detected application questions
    if (resp.hasQuestions && resp.questions?.length) {
      renderQuestions(resp.questions)
      showSection('questions-section', true)
    }

    checkSavedJob(resp.url)
  }

  function renderQuestions(questions) {
    const list = document.getElementById('questions-list')
    document.getElementById('q-count').textContent = `(${questions.length})`
    list.innerHTML = ''

    questions.forEach((q, i) => {
      const card = document.createElement('div')
      card.className = 'q-card'
      card.id = `q-card-${i}`
      card.innerHTML = `
        <div class="q-label">${esc(q.label)}</div>
        <div class="q-row">
          <button class="btn btn-secondary q-btn-answer" data-index="${i}" data-label="${esc(q.label)}">
            <span>✨</span> Get Answer
          </button>
        </div>
      `
      list.appendChild(card)
    })

    list.querySelectorAll('.q-btn-answer').forEach(btn => {
      btn.addEventListener('click', handleAnswerQuestion)
    })
  }

  async function handleAnswerQuestion(e) {
    const btn = e.currentTarget
    const idx = btn.dataset.index
    const label = btn.dataset.label
    const card = document.getElementById(`q-card-${idx}`)

    btn.disabled = true
    btn.innerHTML = '<span class="spinner"></span> Answering…'

    try {
      const res = await fetch(`${appUrl}/api/application-questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: label,
          jobId: savedJobId || '',
          wordLimit: 100,
        }),
      })

      if (!res.ok) throw new Error(`API ${res.status}`)
      const data = await res.json()
      const answer = data.answer || ''

      // Replace the button row with the answer + copy button
      const row = card.querySelector('.q-row')
      row.innerHTML = `
        <div style="flex:1">
          <div class="q-answer" id="q-answer-${idx}">${esc(answer)}</div>
          <div class="q-row" style="margin-top:6px">
            <button class="btn btn-secondary" id="q-copy-${idx}"><span>📋</span> Copy</button>
            <button class="btn btn-ghost q-btn-retry" data-index="${idx}" data-label="${esc(label)}"><span>↺</span> Retry</button>
          </div>
        </div>
      `

      document.getElementById(`q-copy-${idx}`).addEventListener('click', () => {
        navigator.clipboard.writeText(answer).then(() => {
          const copyBtn = document.getElementById(`q-copy-${idx}`)
          copyBtn.innerHTML = '<span>✅</span> Copied'
          setTimeout(() => { copyBtn.innerHTML = '<span>📋</span> Copy' }, 1500)
        })
      })

      card.querySelector('.q-btn-retry').addEventListener('click', (ev) => {
        // Reset card to show answer button again
        card.innerHTML = `
          <div class="q-label">${esc(label)}</div>
          <div class="q-row">
            <button class="btn btn-secondary q-btn-answer" data-index="${idx}" data-label="${esc(label)}">
              <span>✨</span> Get Answer
            </button>
          </div>
        `
        card.querySelector('.q-btn-answer').addEventListener('click', handleAnswerQuestion)
      })

    } catch (err) {
      btn.disabled = false
      btn.innerHTML = '<span>✨</span> Get Answer'
      setStatus('Could not get answer: ' + err.message + ' — Is the app running?', 'error')
    }
  }

  async function checkSavedJob(url) {
    if (!url) return
    try {
      const res = await fetch(`${appUrl}/api/jobs`)
      if (!res.ok) return
      const jobs = await res.json()
      const existing = jobs.find(j => j.url === url)
      if (existing) {
        savedJobId = existing.id
        const score = existing.fitScore?.totalScore
        if (score !== undefined) {
          const scoreEl = document.getElementById('job-score')
          scoreEl.textContent = score
          scoreEl.className = `score ${scoreClass(score)}`
          scoreEl.style.display = ''
        }
        document.getElementById('btn-save').textContent = '✅ Already saved'
        document.getElementById('btn-save').disabled = true
        showSection('kit-section', true)
        document.getElementById('btn-fill').style.display = ''
      }
    } catch { /* backend not running */ }
  }

  // Save job
  document.getElementById('btn-save').addEventListener('click', async () => {
    if (!extractedJob) return
    const btn = document.getElementById('btn-save')
    btn.disabled = true
    btn.innerHTML = '<span class="spinner"></span> Saving…'
    setStatus('')

    try {
      const result = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
          type: 'SAVE_JOB',
          payload: {
            // Send new field names; save-job route accepts both description and text
            description: extractedJob.description || extractedJob.text || '',
            text: extractedJob.description || extractedJob.text || '',
            url: extractedJob.url,
            title: extractedJob.title || extractedJob.probableTitle,
            company: extractedJob.company || extractedJob.probableCompany,
            location: extractedJob.location || extractedJob.probableLocation,
            // Legacy fallback fields the route also reads
            probableTitle: extractedJob.title || extractedJob.probableTitle,
            probableCompany: extractedJob.company || extractedJob.probableCompany,
            probableLocation: extractedJob.location || extractedJob.probableLocation,
          },
        }, resp => {
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message))
          else if (resp?.error) reject(new Error(resp.error))
          else resolve(resp)
        })
      })

      savedJobId = result.jobId
      const score = result.score

      btn.innerHTML = '✅ Saved!'
      setStatus(`Saved: ${result.title} · Score: ${score}`, 'success')

      if (score !== undefined) {
        const scoreEl = document.getElementById('job-score')
        scoreEl.textContent = score
        scoreEl.className = `score ${scoreClass(score)}`
        scoreEl.style.display = ''
      }

      document.getElementById('btn-fill').style.display = ''
    } catch (err) {
      btn.disabled = false
      btn.innerHTML = '💾 Save Job to Trebuchet'
      setStatus('Failed to save: ' + err.message + ' — Is the app running?', 'error')
    }
  })

  document.getElementById('btn-save-selection').addEventListener('click', async () => {
    if (!extractedJob?.selectedText || extractedJob.selectedText.length < 40) {
      setStatus('Select the relevant job text on the page first.', 'warn')
      return
    }
    const btn = document.getElementById('btn-save-selection')
    btn.disabled = true
    btn.innerHTML = '<span class="spinner"></span> Importing…'
    try {
      const result = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
          type: 'SAVE_JOB',
          payload: {
            description: extractedJob.selectedText,
            text: extractedJob.selectedText,
            url: extractedJob.url,
            probableTitle: extractedJob.title || extractedJob.probableTitle,
            probableCompany: extractedJob.company || extractedJob.probableCompany,
            probableLocation: extractedJob.location || extractedJob.probableLocation,
          },
        }, resp => {
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message))
          else if (resp?.error) reject(new Error(resp.error))
          else resolve(resp)
        })
      })
      savedJobId = result.jobId
      btn.innerHTML = '✅ Imported'
      setStatus(`Imported selected text: ${result.title}`, 'success')
      document.getElementById('btn-fill').style.display = ''
    } catch (err) {
      btn.disabled = false
      btn.innerHTML = '<span>✂</span> Import Selected Text'
      setStatus('Failed to import: ' + err.message, 'error')
    }
  })

  // Generate kit
  document.getElementById('btn-generate').addEventListener('click', async () => {
    if (!savedJobId) {
      setStatus('Save the job first, then generate the kit.', 'warn')
      return
    }
    const btn = document.getElementById('btn-generate')
    btn.disabled = true
    btn.innerHTML = '<span class="spinner"></span> Generating…'

    try {
      const res = await fetch(`${appUrl}/api/jobs/${savedJobId}/application-packet`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      })
      if (!res.ok) throw new Error(`API error ${res.status}`)
      setStatus('Apply pack ready. Open Trebuchet to review before sending.', 'success')
      btn.innerHTML = '✅ Apply pack ready'
    } catch (err) {
      btn.disabled = false
      btn.innerHTML = '⚡ Generate Apply Pack'
      setStatus('Error: ' + err.message, 'error')
    }
  })

  // Autofill safe fields — overlay is shown by content.js, no confirm() needed here
  document.getElementById('btn-fill').addEventListener('click', async () => {
    if (!profile) {
      setStatus('Profile not loaded. Make sure the app is running.', 'warn')
      return
    }
    const btn = document.getElementById('btn-fill')
    btn.disabled = true
    btn.innerHTML = '<span class="spinner"></span> Filling…'

    chrome.tabs.sendMessage(currentTab.id, { type: 'AUTOFILL', profile }, (resp) => {
      btn.disabled = false
      btn.innerHTML = '✏️ Fill Safe Fields'

      if (chrome.runtime.lastError || !resp) {
        setStatus('Could not fill fields on this page.', 'error')
        return
      }
      if (resp.filled > 0) {
        setStatus(`Filled ${resp.filled} field${resp.filled > 1 ? 's' : ''}. Review before submitting.`, 'success')
        document.getElementById('fill-warning').style.display = ''
      } else if (resp.cancelled) {
        setStatus('Fill cancelled.', 'info')
      } else {
        setStatus('No safe fields found on this page.', 'info')
      }
    })
  })

  // Open dashboard
  document.getElementById('btn-dashboard').addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD', payload: { path: '/' } })
    window.close()
  })

  document.getElementById('btn-jobs').addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD', payload: { path: '/jobs' } })
    window.close()
  })

  init()
})()
