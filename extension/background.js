// Trebuchet background service worker (Manifest V3)
// Handles messaging between popup/content scripts and the web app API

const DEFAULT_APP_URL = 'http://localhost:3000'

async function getAppUrl() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['appUrl'], (result) => {
      resolve(result.appUrl || DEFAULT_APP_URL)
    })
  })
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SAVE_JOB') {
    handleSaveJob(message.payload).then(sendResponse).catch(err => sendResponse({ error: err.message }))
    return true // keep channel open for async
  }

  if (message.type === 'GET_PROFILE') {
    handleGetProfile().then(sendResponse).catch(err => sendResponse({ error: err.message }))
    return true
  }

  if (message.type === 'OPEN_DASHBOARD') {
    getAppUrl().then(url => {
      chrome.tabs.create({ url: message.payload?.path ? `${url}${message.payload.path}` : url })
      sendResponse({ ok: true })
    })
    return true
  }
})

async function handleSaveJob(payload) {
  const appUrl = await getAppUrl()
  const response = await fetch(`${appUrl}/api/extension/save-job`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    const text = await response.text()
    throw new Error(`API error ${response.status}: ${text}`)
  }
  return response.json()
}

async function handleGetProfile() {
  const appUrl = await getAppUrl()
  const response = await fetch(`${appUrl}/api/profile`)
  if (!response.ok) throw new Error(`Failed to load profile: ${response.status}`)
  return response.json()
}
