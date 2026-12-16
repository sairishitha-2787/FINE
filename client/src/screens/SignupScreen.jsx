import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../api/client'
import AuthLayout from '../components/AuthLayout'
import { Button, TextField } from '../components/ui'
import { focusRing } from '../components/ui/focus'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate({ name, email, password }) {
  const errors = {}
  if (!name.trim()) errors.name = 'Enter your name.'
  if (!email.trim()) errors.email = 'Enter your email.'
  else if (!EMAIL_RE.test(email.trim())) errors.email = 'That email doesn\'t look right.'
  if (!password) errors.password = 'Choose a password.'
  return errors
}

export default function SignupScreen() {
  const navigate = useNavigate()
  const [name, setName]         = useState('')
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [fieldErrors, setFieldErrors] = useState({})

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errors = validate({ name, email, password })
    setFieldErrors(errors)
    if (Object.keys(errors).length) return
    setLoading(true)
    setError('')
    try {
      const res = await api.signup(name, email, password)
      if (res.user_id) {
        const loginRes = await api.login(email, password)
        if (loginRes?.access_token) {
          localStorage.setItem('token', loginRes.access_token)
          localStorage.setItem('user', JSON.stringify(loginRes.user))
          navigate('/onboarding')
        } else {
          setError(errorMessage(loginRes, 'Account created, but signing in failed. Please log in.'))
        }
      } else {
        setError(errorMessage(res, 'Could not create account.'))
      }
    } catch {
      setError('Something went wrong. Please try again.')
    }
    setLoading(false)
  }

  return (
    <AuthLayout
      title="Create your account"
      footer={<>Already have an account?{' '}
        <Link to="/login" className={`font-semibold text-primary rounded-field ${focusRing}`}>Sign in</Link>
      </>}
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <TextField
          label="Name"
          type="text"
          autoComplete="name"
          value={name}
          onChange={e => setName(e.target.value)}
          error={fieldErrors.name}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          error={fieldErrors.password}
        />
        {/* Server errors (e.g. email already used) can't be tied to one field reliably. */}
        {error && <p role="alert" className="text-sm font-semibold text-regret -mt-2">{error}</p>}
        <Button type="submit" disabled={loading} className="mt-1">
          {loading ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  )
}
