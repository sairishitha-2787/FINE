const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')

const getToken = () => localStorage.getItem('token')

const handleResponse = async (response) => {
  if (response.status === 401) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    window.location.href = '/login'
    return
  }
  return response.json()
}

export const api = {
  signup: (name, email, password) =>
    fetch(`${API_URL}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    }).then(res => res.json()),

  login: (email, password) =>
    fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    }).then(res => res.json()),

  completeOnboarding: (data) =>
    fetch(`${API_URL}/user/onboarding`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify(data)
    }).then(handleResponse),

  getTransactions: () =>
    fetch(`${API_URL}/transactions`, {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    }).then(handleResponse),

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

  parseTransaction: ({ text, image_base64, client_datetime }) =>
    fetch(`${API_URL}/transactions/parse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify({
        ...(text ? { text } : {}),
        ...(image_base64 ? { image_base64 } : {}),
        ...(client_datetime ? { client_datetime } : {}),
      })
    }).then(handleResponse),
}
