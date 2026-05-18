chrome.storage.sync.get(['appUrl'], result => {
  document.getElementById('app-url').value = result.appUrl || 'http://localhost:3000'
})

document.getElementById('save-btn').addEventListener('click', () => {
  const url = document.getElementById('app-url').value.trim().replace(/\/$/, '')
  chrome.storage.sync.set({ appUrl: url }, () => {
    const saved = document.getElementById('saved')
    saved.style.display = 'inline'
    setTimeout(() => { saved.style.display = 'none' }, 2000)
  })
})
