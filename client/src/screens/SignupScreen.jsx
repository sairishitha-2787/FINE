import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import Wordmark from '../components/ui/Wordmark'
import Character from '../components/Character'

export default function SignupScreen() {
  const navigate = useNavigate()
  const [name, setName]         = useState('')
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await api.signup(name, email, password)
      if (res.user_id) {
        const loginRes = await api.login(email, password)
        localStorage.setItem('token', loginRes.access_token)
        localStorage.setItem('user', JSON.stringify(loginRes.user))
        navigate('/onboarding')
      } else {
        setError(res.detail || res.error || 'Could not create account.')
      }
    } catch {
      setError('Something went wrong. Please try again.')
    }
    setLoading(false)
  }

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: 'var(--color-bg)',
      backgroundImage: 'radial-gradient(circle, rgba(107,100,120,0.19) 1px, transparent 1px)',
      backgroundSize: '24px 24px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      position: 'relative',
    }}>
      {/* Nebula glow */}
      <div style={{
        position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none',
        background: `
          radial-gradient(ellipse 70% 50% at 20% 30%, transparent  0%, transparent 70%),
          radial-gradient(ellipse 50% 60% at 80% 70%, transparent  0%, transparent 60%),
          var(--color-bg)
        `,
      }} />

      {/* Cat above the card from 768px */}
      <div className="hidden md:block relative z-[1] mb-4">
        <Character kind="cat" mood="Calm" size={96} />
      </div>

      {/* Card: 420px on phones, 480px from 768px */}
      <div className="max-w-[420px] md:max-w-[480px]" style={{
        position: 'relative', zIndex: 1,
        width: '100%',
        backgroundColor: 'var(--color-surface)',
        border: '1px solid rgba(107,100,120,0.19)',
        borderRadius: '8px',
        padding: '40px',
        boxShadow: 'var(--shadow-card)',
      }}>

        {/* Brand */}
        <Wordmark as="p" style={{ textAlign: 'center', margin: '0 0 10px' }} />

        <p style={{
          fontFamily: 'var(--font-sans)',
          fontWeight: 300,
          fontSize: '10px',
          letterSpacing: '0.3em',
          textTransform: 'uppercase',
          color: 'var(--color-muted)',
          textAlign: 'center',
          margin: '0 0 24px',
        }}>Finance Intelligent Ecosystem</p>

        <hr style={{ border: 'none', borderTop: '1px solid rgba(107,100,120,0.13)', marginBottom: '28px' }} />

        <p style={{
          fontFamily: 'var(--font-sans)', fontWeight: 700,
          fontSize: '14px',
          color: 'var(--color-ink)',
          textAlign: 'center',
          margin: '0 0 28px',
        }}>CREATE ACCOUNT</p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Field
            label="Name"
            type="text"
            value={name}
            placeholder="your name"
            onChange={e => setName(e.target.value)}
          />
          <Field
            label="Email"
            type="email"
            value={email}
            placeholder="your@email.com"
            onChange={e => setEmail(e.target.value)}
          />
          <Field
            label="Password"
            type="password"
            value={password}
            placeholder="••••••••"
            onChange={e => setPassword(e.target.value)}
          />

          {error && (
            <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', color: 'var(--color-primary)', margin: 0 }}>
              {error}
            </p>
          )}

          <SubmitButton loading={loading} label="CREATE ACCOUNT →" />
        </form>

        <p style={{
          fontFamily: 'var(--font-sans)',
          fontSize: '13px',
          color: 'var(--color-muted)',
          textAlign: 'center',
          marginTop: '24px',
          marginBottom: 0,
        }}>
          Already have an account?{' '}
          <span
            onClick={() => navigate('/login')}
            style={{ color: 'var(--color-primary)', cursor: 'pointer' }}
          >
            Sign In
          </span>
        </p>
      </div>
    </div>
  )
}

function Field({ label, type, value, placeholder, onChange }) {
  const [focused, setFocused] = useState(false)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <label style={{
        fontFamily: 'var(--font-sans)',
        fontSize: '11px',
        color: 'var(--color-muted)',
        textTransform: 'uppercase',
        letterSpacing: '0.1em',
      }}>{label}</label>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        required
        style={{
          width: '100%',
          padding: '12px 16px',
          backgroundColor: 'var(--color-bg)',
          border: `1px solid ${focused ? 'var(--color-primary)' : 'rgba(107,100,120,0.25)'}`,
          borderRadius: '4px',
          color: 'var(--color-ink)',
          fontFamily: 'var(--font-sans)',
          fontSize: '14px',
          outline: 'none',
          boxShadow: focused ? '0 0 0 2px rgba(59,37,89,0.19)' : 'none',
          boxSizing: 'border-box',
          transition: 'border-color 0.15s, box-shadow 0.15s',
        }}
      />
    </div>
  )
}

function SubmitButton({ loading, label }) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      type="submit"
      disabled={loading}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: '100%',
        padding: '14px',
        background: 'var(--color-primary)',
        border: 'none',
        borderRadius: '4px',
        fontFamily: 'var(--font-sans)', fontWeight: 700,
        fontSize: '14px',
        color: '#fff',
        cursor: loading ? 'not-allowed' : 'pointer',
        opacity: loading ? 0.7 : 1,
        filter: hovered && !loading ? 'brightness(1.1)' : 'none',
        transform: hovered && !loading ? 'scale(1.02)' : 'scale(1)',
        transition: 'filter 0.15s, transform 0.15s',
      }}
    >
      {loading ? 'loading...' : label}
    </button>
  )
}
