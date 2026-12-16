import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../api/client'
import AuthLayout from '../components/AuthLayout'
import { Button, TextField } from '../components/ui'
import { focusRing } from '../components/ui/focus'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate({ email, password }) {
  const errors = {}
  if (!email.trim()) errors.email = 'Enter your email.'
  else if (!EMAIL_RE.test(email.trim())) errors.email = 'That email doesn\'t look right.'
  if (!password) errors.password = 'Enter your password.'
  return errors
}

export default function LoginScreen() {
  const navigate = useNavigate()
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [fieldErrors, setFieldErrors] = useState({})

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errors = validate({ email, password })
    setFieldErrors(errors)
    if (Object.keys(errors).length) return
    setLoading(true)
    setError('')
    try {
      const res = await api.login(email, password)
      if (res.access_token) {
        localStorage.setItem('token', res.access_token)
        localStorage.setItem('user', JSON.stringify(res.user))
        navigate(res.user.onboarding_complete ? '/dashboard' : '/onboarding')
      } else {
        setError(errorMessage(res, 'Invalid email or password.'))
      }
    } catch {
      setError('Something went wrong. Please try again.')
    }
    setLoading(false)
  }

  return (
    <AuthLayout
      title="Sign in"
      footer={<>Don't have an account?{' '}
        <Link to="/signup" className={`font-semibold text-primary rounded-field ${focusRing}`}>Sign up</Link>
      </>}
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        {/* Sign-in failures belong to the credentials, so they sit under the password. */}
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          error={fieldErrors.password || error}
        />
        <Button type="submit" disabled={loading} className="mt-1">
          {loading ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
  )
}
