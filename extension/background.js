/*
 * FINE nudge background service worker.
 *
 * - Closes the tab when the overlay's "Close tab" is pressed. (A content
 *   script can't close a tab it didn't open; window.close() is ignored.)
 * - Fetches late-night regret stats from the FINE API. This runs here, not in
 *   the content script, because the API only allows the web app's origin for
 *   CORS; the extension's host_permissions let the worker call it directly.
 * - Remembers "Buy anyway" purchases so the app can ask about them tomorrow.
 */

const DEFAULT_API = 'http://127.0.0.1:8000'
const STATS_PATH = '/insights/late-night' // not built on the server yet; see README
const FETCH_TIMEOUT_MS = 3000
const MAX_PENDING = 20

async function lateNightStats() {
  const { apiBase, token } = await chrome.storage.local.get(['apiBase', 'token'])
  if (!token) return null // not signed in from the extension yet

  const base = String(apiBase || DEFAULT_API).replace(/\/+$/, '')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(base + STATS_PATH, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
    if (!res.ok) return null
    const body = await res.json()
    const regretted = Number(body?.regretted)
    const total = Number(body?.total)
    if (!Number.isInteger(regretted) || !Number.isInteger(total)) return null
    if (total <= 0 || regretted < 0 || regretted > total) return null
    return { regretted, total }
  } catch {
    return null // offline, server down, endpoint missing, bad JSON
  } finally {
    clearTimeout(timer)
  }
}

async function rememberBuy(message, sender) {
  let site = null
  try {
    // Only the shop's hostname: checkout URLs can carry order and session ids.
    site = sender.tab?.url ? new URL(sender.tab.url).hostname : null
  } catch {
    site = null
  }
  const amount = Number(message.amount)
  const entry = {
    site,
    amount: Number.isFinite(amount) && amount > 0 ? amount : null,
    night: Boolean(message.night),
    at: new Date().toISOString(),
  }
  const { pendingCheckins = [] } = await chrome.storage.local.get('pendingCheckins')
  const next = [...pendingCheckins, entry].slice(-MAX_PENDING)
  await chrome.storage.local.set({ pendingCheckins: next })
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Only our own content scripts talk to us.
  if (sender.id !== chrome.runtime.id || !message || typeof message.type !== 'string') return false

  switch (message.type) {
    case 'fine:close-tab':
      if (sender.tab?.id != null) {
        chrome.tabs.remove(sender.tab.id).catch(() => {})
      }
      sendResponse(true)
      return false

    case 'fine:late-night-stats':
      lateNightStats().then(sendResponse)
      return true // async response

    case 'fine:remember-buy':
      rememberBuy(message, sender).then(() => sendResponse(true), () => sendResponse(false))
      return true

    default:
      return false
  }
})
