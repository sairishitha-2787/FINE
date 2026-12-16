import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { api } from '../api/client'
import { logOut } from '../lib/auth'

// ─── Pixel checkbox ───────────────────────────────────────────────────────────

function PixelCheckbox({ selected }) {
  return (
    <div style={{
      width: '16px', height: '16px', flexShrink: 0,
      border: `2px solid ${selected ? 'var(--color-primary)' : 'var(--color-muted)'}`,
      backgroundColor: selected ? 'var(--color-primary)' : 'transparent',
      borderRadius: '2px',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      position: 'relative',
      transition: 'background-color 0.15s, border-color 0.15s',
    }}>
      {selected && (
        <>
          <div style={{
            position: 'absolute',
            width: '2px', height: '6px',
            backgroundColor: '#fff',
            bottom: '2px', left: '3px',
            transform: 'rotate(-45deg)',
            transformOrigin: 'bottom left',
          }} />
          <div style={{
            position: 'absolute',
            width: '8px', height: '2px',
            backgroundColor: '#fff',
            bottom: '2px', left: '3px',
            transform: 'rotate(-45deg)',
            transformOrigin: 'bottom left',
          }} />
        </>
      )}
    </div>
  )
}

// ─── Option row ───────────────────────────────────────────────────────────────

function OptionRow({ label, selected, onSelect }) {
  const [hovered, setHovered] = useState(false)
  return (
    <motion.div
      whileTap={{ scale: 0.98 }}
      onClick={onSelect}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: '12px',
        padding: '12px 16px',
        backgroundColor: selected ? 'rgba(59,37,89,0.06)' : hovered ? 'rgba(107,100,120,0.06)' : 'var(--color-bg)',
        border: `1px solid ${selected ? 'var(--color-primary)' : hovered ? 'var(--color-muted)' : 'rgba(107,100,120,0.19)'}`,
        borderRadius: '4px',
        cursor: 'pointer',
        transition: 'background-color 0.15s, border-color 0.15s',
        userSelect: 'none',
      }}
    >
      <PixelCheckbox selected={selected} />
      <span style={{
        fontFamily: 'var(--font-sans)', fontSize: '14px',
        color: selected ? 'var(--color-ink)' : 'var(--color-muted)',
        transition: 'color 0.15s',
      }}>{label}</span>
    </motion.div>
  )
}

// ─── Text input ───────────────────────────────────────────────────────────────

function Field({ label, type = 'text', value, onChange }) {
  const [focused, setFocused] = useState(false)
  return (
    <div>
      <label style={{
        fontFamily: 'var(--font-sans)', fontSize: '11px',
        color: 'var(--color-muted)', textTransform: 'uppercase',
        letterSpacing: '0.1em', display: 'block', marginBottom: '6px',
      }}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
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

// ─── Preference group ─────────────────────────────────────────────────────────

function PreferenceGroup({ label, options, value, onChange }) {
  return (
    <div style={{ marginBottom: '24px' }}>
      <p style={{
        fontFamily: 'var(--font-sans)', fontSize: '12px',
        color: 'var(--color-muted)', margin: '0 0 10px',
        textTransform: 'uppercase', letterSpacing: '0.08em',
      }}>{label}</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {options.map(opt => (
          <OptionRow
            key={opt}
            label={opt}
            selected={value === opt}
            onSelect={() => onChange(opt)}
          />
        ))}
      </div>
    </div>
  )
}

// ─── Card ─────────────────────────────────────────────────────────────────────

function Card({ children }) {
  return (
    <div style={{
      backgroundColor: 'var(--color-surface)',
      border: '1px solid rgba(107,100,120,0.19)',
      borderRadius: '8px',
      padding: '24px',
      marginBottom: '16px',
    }}>{children}</div>
  )
}

function SectionLabel({ text }) {
  return (
    <p style={{
      fontFamily: 'var(--font-sans)', fontWeight: 700,
      fontSize: '12px', color: 'var(--color-muted)',
      margin: '0 0 16px', letterSpacing: '0.08em',
    }}>{text}</p>
  )
}

// ─── SettingsScreen ───────────────────────────────────────────────────────────

export default function SettingsScreen() {
  const navigate = useNavigate()
  const user = JSON.parse(localStorage.getItem('user') || '{}')

  const [name,               setName]               = useState(user.name || '')
  const [email,              setEmail]              = useState(user.email || '')
  const [communicationStyle, setCommunicationStyle] = useState(user.communication_style || '')
  const [financialSituation, setFinancialSituation] = useState(user.financial_situation || '')
  const [nudgePreference,    setNudgePreference]    = useState(user.nudge_preference || '')
  const [loading,            setLoading]            = useState(false)
  const [success,            setSuccess]            = useState(false)
  const [error,              setError]              = useState('')

  const handleSave = async () => {
    setLoading(true)
    setError('')
    setSuccess(false)
    try {
      // TODO: update name/email via PUT /user/profile once endpoint exists
      const res = await api.completeOnboarding({
        communication_style: communicationStyle,
        financial_situation: financialSituation,
        nudge_preference:    nudgePreference,
      })
      if (res && !res.detail) {
        localStorage.setItem('user', JSON.stringify({
          ...user,
          communication_style: communicationStyle,
          financial_situation: financialSituation,
          nudge_preference:    nudgePreference,
        }))
        setSuccess(true)
        setTimeout(() => setSuccess(false), 3000)
      } else {
        setError(res?.detail || 'Something went wrong.')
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
      position: 'relative',
    }}>
      {/* Nebula glow */}
      <div style={{
        position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none',
        background: `
          radial-gradient(ellipse 70% 50% at 20% 30%, transparent 0%, transparent 70%),
          radial-gradient(ellipse 50% 60% at 80% 70%, transparent 0%, transparent 60%),
          var(--color-bg)
        `,
      }} />

      <div style={{ position: 'relative', zIndex: 1, maxWidth: '560px', margin: '0 auto', padding: '32px 24px' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '28px' }}>
          <span
            onClick={() => navigate('/dashboard')}
            style={{ fontFamily: 'var(--font-sans)', fontSize: '18px', color: 'var(--color-muted)', cursor: 'pointer', lineHeight: 1 }}
          >←</span>
          <p style={{
            fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: '14px',
            background: 'linear-gradient(135deg, var(--color-primary), var(--color-ink))',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
            margin: 0,
          }}>SETTINGS</p>
          <div style={{ width: '18px' }} />
        </div>

        {/* Profile card */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <Card>
            <SectionLabel text="Profile" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <Field label="Name" value={name} onChange={e => setName(e.target.value)} />
              <Field label="Email" type="email" value={email} onChange={e => setEmail(e.target.value)} />
            </div>
          </Card>
        </motion.div>

        {/* Preferences card */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.08 }}>
          <Card>
            <SectionLabel text="Preferences" />

            <PreferenceGroup
              label="How do you like your insights?"
              options={['Brief', 'Detailed', 'Visual', 'Visual + Brief', 'Visual + Detailed']}
              value={communicationStyle}
              onChange={setCommunicationStyle}
            />

            <PreferenceGroup
              label="Which best describes you?"
              options={[
                'Student with tight budget',
                'Student with moderate spending',
                'Working / earning regularly',
              ]}
              value={financialSituation}
              onChange={setFinancialSituation}
            />

            <PreferenceGroup
              label="When should FINE speak up?"
              options={['Only when I ask', 'Gentle weekly summaries', 'Nudge me in the moment']}
              value={nudgePreference}
              onChange={setNudgePreference}
            />
          </Card>
        </motion.div>

        {/* Error */}
        {error && (
          <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', color: 'var(--color-primary)', margin: '0 0 12px' }}>
            {error}
          </p>
        )}

        {/* Success */}
        <AnimatePresence>
          {success && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                fontFamily: 'var(--font-sans)', fontWeight: 700,
                fontSize: '13px', color: 'var(--color-worth)',
                margin: '0 0 12px', letterSpacing: '0.08em',
              }}
            >
              CHANGES SAVED!
            </motion.p>
          )}
        </AnimatePresence>

        {/* Save button */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.16 }}>
          <button
            onClick={handleSave}
            disabled={loading}
            style={{
              width: '100%',
              padding: '14px',
              background: 'var(--color-primary)',
              border: 'none',
              borderRadius: '4px',
              fontFamily: 'var(--font-sans)', fontWeight: 700,
              fontSize: '13px',
              color: '#fff',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.6 : 1,
              transition: 'opacity 0.15s',
            }}
          >
            {loading ? 'SAVING...' : 'SAVE CHANGES →'}
          </button>
        </motion.div>

        <button
          type="button"
          onClick={() => logOut(navigate)}
          style={{
            width: '100%', marginTop: '12px', padding: '14px',
            background: 'var(--color-surface)', border: '1px solid var(--color-border)',
            borderRadius: '4px', fontFamily: 'var(--font-sans)', fontWeight: 700,
            fontSize: '13px', color: 'var(--color-ink)', cursor: 'pointer',
          }}
        >
          LOG OUT
        </button>

      </div>
    </div>
  )
}
