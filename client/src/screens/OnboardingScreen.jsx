import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { api } from '../api/client'
import Wordmark from '../components/ui/Wordmark'
import Character from '../components/Character'

// ─── Questions ────────────────────────────────────────────────────────────────

const STEPS = [
  {
    key: 'communication_style',
    label: 'QUESTION 1 OF 3',
    question: 'How do you like your insights?',
    options: ['Brief', 'Detailed', 'Visual', 'Visual + Brief', 'Visual + Detailed'],
  },
  {
    key: 'financial_situation',
    label: 'QUESTION 2 OF 3',
    question: 'Which best describes you?',
    options: [
      'Student with tight budget',
      'Student with moderate spending',
      'Working / earning regularly',
    ],
  },
  {
    key: 'nudge_preference',
    label: 'QUESTION 3 OF 3',
    question: 'When should FINE speak up?',
    multi: true,
    options: [
      'Only when I ask',
      'Gentle weekly summaries',
      'Nudge me in the moment',
    ],
  },
]

// ─── StepDots ─────────────────────────────────────────────────────────────────

function StepDots({ current }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '32px' }}>
      {STEPS.map((_, i) => {
        const completed = i < current
        const active    = i === current
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center' }}>
            <motion.div
              animate={{
                backgroundColor: completed || active ? 'var(--color-primary)' : 'rgba(107,100,120,0.25)',
                boxShadow: active
                  ? 'none'
                  : completed
                  ? 'none'
                  : 'none',
              }}
              transition={{ duration: 0.4, ease: 'easeInOut' }}
              style={{ width: '12px', height: '12px', borderRadius: '50%', flexShrink: 0 }}
            />
            {i < STEPS.length - 1 && (
              <motion.div
                animate={{
                  backgroundColor: completed
                    ? 'var(--color-primary)'
                    : 'rgba(107,100,120,0.13)',
                  boxShadow: completed ? 'none' : 'none',
                }}
                transition={{ duration: 0.4, ease: 'easeInOut' }}
                style={{ width: '60px', height: '2px', flexShrink: 0 }}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}

// ─── PixelCheckbox ────────────────────────────────────────────────────────────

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
          {/* Pixel checkmark — vertical bar of L */}
          <div style={{
            position: 'absolute',
            width: '2px', height: '6px',
            backgroundColor: '#fff',
            bottom: '2px', left: '3px',
            transform: 'rotate(-45deg)',
            transformOrigin: 'bottom left',
          }} />
          {/* Horizontal bar of L */}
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

// ─── OptionRow ────────────────────────────────────────────────────────────────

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
        fontFamily: 'var(--font-sans)',
        fontSize: '14px',
        color: 'var(--color-ink)',
      }}>{label}</span>
    </motion.div>
  )
}

// ─── OnboardingScreen ─────────────────────────────────────────────────────────

export default function OnboardingScreen() {
  const navigate = useNavigate()
  const [currentStep, setCurrentStep] = useState(0)
  const [direction, setDirection]     = useState(1)   // 1 = forward, -1 = back
  const [answers, setAnswers]         = useState({
    communication_style: null,
    financial_situation: null,
    nudge_preference: [],
  })
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')

  const step       = STEPS[currentStep]
  const selected   = answers[step.key]
  const canAdvance = step.multi ? selected.length > 0 : selected !== null

  const selectOption = (option) => {
    if (step.multi) {
      setAnswers(prev => {
        const list = prev[step.key]
        const next = list.includes(option)
          ? list.filter(item => item !== option)
          : [...list, option]
        return { ...prev, [step.key]: next }
      })
    } else {
      setAnswers(prev => ({ ...prev, [step.key]: option }))
    }
  }

  const goNext = () => {
    if (!canAdvance) return
    setDirection(1)
    setCurrentStep(s => s + 1)
  }

  const goBack = () => {
    setDirection(-1)
    setCurrentStep(s => s - 1)
  }

  const handleFinish = async () => {
    if (!canAdvance) return
    setLoading(true)
    setError('')
    try {
      const nudgePrefValue = Array.isArray(answers.nudge_preference)
        ? answers.nudge_preference.join(', ')
        : answers.nudge_preference

      const res = await api.completeOnboarding({
        communication_style: answers.communication_style,
        financial_situation: answers.financial_situation,
        nudge_preference:    nudgePrefValue,
      })
      if (res && !res.detail && !res.error) {
        const user = JSON.parse(localStorage.getItem('user') || '{}')
        localStorage.setItem('user', JSON.stringify({
          ...user,
          onboarding_complete: true,
          communication_style: answers.communication_style,
          financial_situation: answers.financial_situation,
          nudge_preference: nudgePrefValue,
        }))
        navigate('/dashboard')
      } else {
        setError(res?.detail || res?.error || 'Something went wrong.')
      }
    } catch {
      setError('Something went wrong. Please try again.')
    }
    setLoading(false)
  }

  const slideVariants = {
    enter:  (dir) => ({ x: dir > 0 ? 60 : -60, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit:   (dir) => ({ x: dir > 0 ? -60 : 60, opacity: 0 }),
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

      {/* Card: 520px on phones, 480px from 768px */}
      <div className="max-w-[520px] md:max-w-[480px]" style={{
        position: 'relative', zIndex: 1,
        width: '100%',
        backgroundColor: 'var(--color-surface)',
        border: '1px solid rgba(107,100,120,0.19)',
        borderRadius: '8px',
        padding: '40px',
        boxShadow: 'var(--shadow-card)',
        overflow: 'hidden',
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
          margin: '0 0 28px',
        }}>Finance Intelligent Ecosystem</p>

        <StepDots current={currentStep} />

        {/* Animated question + options */}
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={currentStep}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.28, ease: 'easeInOut' }}
          >
            {/* Question label */}
            <p style={{
              fontFamily: 'var(--font-sans)', fontWeight: 700,
              fontSize: '13px',
              color: 'var(--color-muted)',
              textTransform: 'uppercase',
              marginBottom: '8px',
              letterSpacing: '0.05em',
            }}>{step.label}</p>

            {/* Question text */}
            <p style={{
              fontFamily: 'var(--font-sans)',
              fontSize: '18px',
              fontWeight: 500,
              color: 'var(--color-ink)',
              marginBottom: step.multi ? '6px' : '24px',
            }}>{step.question}</p>

            {step.multi && (
              <p style={{
                fontFamily: 'var(--font-sans)',
                fontSize: '12px',
                color: 'var(--color-ink-muted)',
                marginTop: 0,
                marginBottom: '20px',
              }}>Select one or more</p>
            )}

            {/* Options */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '32px' }}>
              {step.options.map(opt => (
                <OptionRow
                  key={opt}
                  label={opt}
                  selected={step.multi ? selected.includes(opt) : selected === opt}
                  onSelect={() => selectOption(opt)}
                />
              ))}
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Error */}
        {error && (
          <p style={{
            fontFamily: 'var(--font-sans)',
            fontSize: '13px',
            color: 'var(--color-primary)',
            marginBottom: '16px',
          }}>{error}</p>
        )}

        {/* Navigation buttons */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {/* Back — hidden on step 0 */}
          <div style={{ width: '100px' }}>
            {currentStep > 0 && (
              <button
                onClick={goBack}
                style={{
                  background: 'transparent',
                  border: '1px solid rgba(107,100,120,0.25)',
                  borderRadius: '4px',
                  padding: '10px 16px',
                  fontFamily: 'var(--font-sans)', fontWeight: 700,
                  fontSize: '12px',
                  color: 'var(--color-muted)',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                ← BACK
              </button>
            )}
          </div>

          {/* Next / Finish */}
          <button
            onClick={currentStep < STEPS.length - 1 ? goNext : handleFinish}
            disabled={!canAdvance || loading}
            style={{
              background: 'var(--color-primary)',
              border: 'none',
              borderRadius: '4px',
              padding: '10px 20px',
              fontFamily: 'var(--font-sans)', fontWeight: 700,
              fontSize: '12px',
              color: '#fff',
              cursor: canAdvance && !loading ? 'pointer' : 'not-allowed',
              opacity: canAdvance && !loading ? 1 : 0.45,
              whiteSpace: 'nowrap',
              transition: 'opacity 0.15s',
            }}
          >
            {loading
              ? 'loading...'
              : currentStep < STEPS.length - 1
              ? 'NEXT →'
              : 'FINISH →'}
          </button>
        </div>
      </div>
    </div>
  )
}
