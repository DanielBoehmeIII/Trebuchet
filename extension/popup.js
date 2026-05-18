// Trebuchet popup script
;(function () {
  'use strict'

  const DEFAULT_APP_URL = 'http://localhost:3000'

  let currentTab = null
  let extractedJob = null
  let savedJobId = null
  let profile = null

  function getAppUrl() {
    return new Promise(resolve => {
      chrome.storage.sync.get(['appUrl'], result => resolve(result.appUrl || DEFAULT_APP_URL))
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

  async function init() {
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
      const result = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => typeof chrome !== 'undefined' && window.__trebuchetReady,
      })

      // Extract job text
      chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_JOB' }, (resp) => {
        if (chrome.runtime.lastError || !resp) {
          // Try injecting content script manually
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

    if (!resp.text || resp.text.length < 100) {
      setPageStatus('No job found on this page')
      showSection('no-job-section', true)
      return
    }

    // Try to parse title/company from text
    const lines = resp.text.split('\n').filter(l => l.trim())
    const title = lines[0]?.slice(0, 60) || resp.title?.slice(0, 60) || 'Unknown Role'
    const company = lines[1]?.slice(0, 40) || new URL(resp.url).hostname.replace('www.', '') || ''

    document.getElementById('detected-title').textContent = title
    document.getElementById('detected-company').textContent = company

    setPageStatus('Job page detected')
    showSection('job-section', true)
    showSection('kit-section', true)

    // Check if already saved
    checkSavedJob(resp.url)
  }

  async function checkSavedJob(url) {
    if (!url) return
    try {
      const appUrl = await getAppUrl()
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
          payload: { text: extractedJob.text, url: extractedJob.url },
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
      const appUrl = await getAppUrl()
      const res = await fetch(`${appUrl}/api/jobs/${savedJobId}/generate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      })
      if (!res.ok) throw new Error(`API error ${res.status}`)
      setStatus('Application kit ready! Open the dashboard to review.', 'success')
      btn.innerHTML = '✅ Kit generated'
    } catch (err) {
      btn.disabled = false
      btn.innerHTML = '⚡ Generate Application Kit'
      setStatus('Error: ' + err.message, 'error')
    }
  })

  // Autofill safe fields
  document.getElementById('btn-fill').addEventListener('click', async () => {
    if (!profile) {
      setStatus('Profile not loaded. Make sure the app is running.', 'warn')
      return
    }
    const btn = document.getElementById('btn-fill')
    btn.disabled = true
    btn.innerHTML = '<span class="spinner"></span> Filling…'

    chrome.tabs.sendMessage(currentTab.id, { type: 'AUTOFILL', profile }, (resp) => {
      if (chrome.runtime.lastError || !resp) {
        btn.disabled = false
        btn.innerHTML = '✏️ Fill Safe Fields'
        setStatus('Could not fill fields on this page.', 'error')
        return
      }
      btn.disabled = false
      btn.innerHTML = '✏️ Fill Safe Fields'
      if (resp.filled > 0) {
        setStatus(`Filled ${resp.filled} field${resp.filled > 1 ? 's' : ''}. Review before submitting.`, 'success')
        document.getElementById('fill-warning').style.display = ''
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
