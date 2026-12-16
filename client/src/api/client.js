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

  // Reads a receipt image into a draft transaction (fields may be null).
  // Falls back to a sample draft when VITE_MOCK_PARSE=true or the endpoint
  // isn't deployed yet (404/405). Resolves to undefined on 401 (redirecting).
  parseReceipt: async (file) => {
    if (import.meta.env.VITE_MOCK_PARSE === 'true') {
      return { draft: await mockParseDraft(), mocked: true }
    }
    const form = new FormData()
    form.append('file', file)
    let response
    try {
      response = await fetch(`${API_URL}/transactions/parse`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${getToken()}` }, // no Content-Type: the browser sets the multipart boundary
        body: form,
      })
    } catch {
      throw new Error(NETWORK_ERROR)
    }
    if (response.status === 404 || response.status === 405) {
      return { draft: await mockParseDraft(), mocked: true }
    }
    const body = await handleResponse(response)
    if (body === undefined) return undefined
    if (!response.ok || body.error || body.detail) {
      throw new Error(errorMessage(body, "Couldn't read that receipt."))
    }
    return { draft: body, mocked: false }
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
