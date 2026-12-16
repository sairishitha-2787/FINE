// Base URL comes from VITE_API_URL at build time (set it for deploys); local dev falls back to the FastAPI default.
const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')

import { mockParseDraft } from './mockParse'

const getToken = () => localStorage.getItem('token')

/**
 * Human-readable message from an API response body. Handles:
 *   - FastAPI HTTPException:  { detail: "..." }
 *   - FastAPI 422 validation: { detail: [{ msg: "..." }, ...] }
 *   - older endpoints:        HTTP 200 + { error: "..." }
 */
export function errorMessage(res, fallback = 'Something went wrong.') {
  const detail = res?.detail
  if (typeof detail === 'string' && detail) return detail
  if (Array.isArray(detail)) {
    const msgs = detail.map(d => d?.msg).filter(Boolean)
    if (msgs.length) return msgs.join('. ')
  }
  if (typeof res?.error === 'string' && res.error) return res.error
  return fallback
}

// Parse JSON without throwing on empty or non-JSON bodies. Non-OK responses
// that carry no explanation get a detail of "Request failed (<status>)".
async function parseBody(response) {
  let body = {}
  try {
    const text = await response.text()
    if (text) body = JSON.parse(text)
  } catch {
    body = {}
  }
  if (body === null || typeof body !== 'object') body = { value: body }
  if (!response.ok && !body.detail && !body.error) {
    body.detail = `Request failed (${response.status})`
  }
  return body
}

const handleResponse = async (response) => {
  if (response.status === 401) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    window.location.href = '/login'
    return
  }
  return parseBody(response)
}

const NETWORK_ERROR = "Can't reach the FINE server. Check your connection, or that the backend is running."

// Phone photos can be 5-10 MB; the parser only needs enough pixels to read the
// text. Downscale to at most 1600px on the long side as JPEG. If the browser
// can't decode the file (e.g. HEIC on desktop), send it as it is.
const MAX_RECEIPT_SIDE = 1600

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error("Couldn't read that file."))
    reader.readAsDataURL(blob)
  })
}

async function imageToDataUrl(file) {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_RECEIPT_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close?.()
    return canvas.toDataURL('image/jpeg', 0.85)
  } catch {
    return readAsDataUrl(file)
  }
}

// POST /transactions/parse with { text } or { image_base64 }. Resolves to
// { draft, mocked }, or undefined on 401; throws an Error with a readable message.
async function parseDraft(payload, { mockIfMissing = false } = {}) {
  let response
  try {
    response = await fetch(`${API_URL}/transactions/parse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`,
      },
      body: JSON.stringify({ ...payload, client_datetime: new Date().toISOString() }),
    })
  } catch {
    throw new Error(NETWORK_ERROR)
  }
  if (mockIfMissing && (response.status === 404 || response.status === 405)) {
    return { draft: await mockParseDraft(), mocked: true }
  }
  const body = await handleResponse(response)
  if (body === undefined) return undefined
  if (!response.ok || body.error || body.detail) {
    throw new Error(errorMessage(body, payload.text ? "Couldn't understand that. Fill the form instead." : "Couldn't read that receipt."))
  }
  return { draft: body, mocked: false }
}

export const api = {
  signup: (name, email, password) =>
    fetch(`${API_URL}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    }).then(parseBody),

  login: (email, password) =>
    fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    }).then(parseBody),

  completeOnboarding: (data) =>
    fetch(`${API_URL}/user/onboarding`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify(data)
    }).then(handleResponse),

  // Throws an Error with a readable message on failure, so screens can show
  // an error state instead of looking like an empty account.
  // Resolves to undefined on 401 (handleResponse is already redirecting to login).
  getTransactions: () =>
    fetch(`${API_URL}/transactions`, {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    })
      .catch(() => { throw new Error(NETWORK_ERROR) })
      .then(handleResponse)
      .then(body => {
        if (body === undefined) return body
        if (body.error || body.detail || !Array.isArray(body.transactions)) {
          throw new Error(errorMessage(body, "Couldn't load your transactions."))
        }
        return body
      }),

  // Turns a typed description ("450 on Swiggy, stressed after work") into a
  // draft transaction via the AI parser. Same result shape as parseReceipt.
  parseText: (text) => parseDraft({ text }),

  // Reads a receipt image into a draft transaction (fields may be null).
  // Falls back to a sample draft when VITE_MOCK_PARSE=true or the endpoint
  // isn't deployed (404/405). Resolves to undefined on 401 (redirecting).
  parseReceipt: async (file) => {
    if (import.meta.env.VITE_MOCK_PARSE === 'true') {
      return { draft: await mockParseDraft(), mocked: true }
    }
    const image_base64 = await imageToDataUrl(file)
    return parseDraft({ image_base64 }, { mockIfMissing: true })
  },

  logTransaction: (data) =>
    fetch(`${API_URL}/transactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify(data)
    }).then(handleResponse),

  updateReflection: (transactionId, reflection) =>
    fetch(`${API_URL}/transactions/${transactionId}/reflection`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify({ reflection })
    }).then(handleResponse),

  // Like updateReflection, but rejects with an Error carrying `status` when the
  // request fails, so callers can fall back when the endpoint isn't deployed.
  setReflection: async (transactionId, reflection) => {
    const res = await fetch(`${API_URL}/transactions/${transactionId}/reflection`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify({ reflection })
    })
    if (res.status === 401) return handleResponse(res)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      const err = new Error(typeof body?.detail === 'string' ? body.detail : `Request failed (${res.status})`)
      err.status = res.status
      throw err
    }
    return res.json()
  },

  // Weekly coach note (Dashwanth's B6). Rejects with `status` on failure so the
  // coach card can show a friendly retry when the endpoint isn't deployed.
  getCoachNote: async () => {
    const res = await fetch(`${API_URL}/coach/weekly`, {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    })
    if (res.status === 401) return handleResponse(res)
    if (!res.ok) {
      const err = new Error(`Coach note failed (${res.status})`)
      err.status = res.status
      throw err
    }
    return res.json()
  },

  checkNudge: (mood, category) =>
    fetch(`${API_URL}/nudge/check`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify({ mood, category })
    }).then(handleResponse),
}
