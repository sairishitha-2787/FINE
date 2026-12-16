import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { api, errorMessage } from '../api/client'
import Character from '../components/Character'
import { Button } from '../components/ui'
import { focusRing } from '../components/ui/focus'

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

// ─── Progress dots ────────────────────────────────────────────────────────────

function ProgressDots({ current }) {
  return (
    <div
      role="progressbar"
      aria-label="Onboarding progress"
      aria-valuemin={1}
      aria-valuemax={STEPS.length}
      aria-valuenow={current + 1}
      aria-valuetext={`Question ${current + 1} of ${STEPS.length}`}
      className="flex items-center justify-center gap-2"
    >
      {STEPS.map((_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`h-2 rounded-pill transition-all duration-300 ${
            i === current ? 'w-6 bg-primary' : i < current ? 'w-2 bg-primary' : 'w-2 bg-border'
          }`}
        />
      ))}
    </div>
  )
}

// ─── Options: full-width outline buttons, plum when chosen ────────────────────

function OptionList({ label, options, value, onChange }) {
  const refs = useRef([])
  const current = options.indexOf(value)

  // Arrow keys move and select, as a radiogroup should.
  function handleKeyDown(e, i) {
    const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }
    if (!(e.key in keys)) return
    e.preventDefault()
    const next = (i + keys[e.key] + options.length) % options.length
    onChange(options[next])
    refs.current[next]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-3">
      {options.map((opt, i) => {
        const selected = opt === value
        return (
          <Button
            key={opt}
            ref={el => { refs.current[i] = el }}
            variant="outline"
            role="radio"
            aria-checked={selected}
            tabIndex={selected || (current === -1 && i === 0) ? 0 : -1}
            onClick={() => onChange(opt)}
            onKeyDown={e => handleKeyDown(e, i)}
            className={`w-full h-[52px] text-md transition-colors ${
              selected ? 'bg-primary! border-primary! text-white!' : ''
            }`}
          >
            {opt}
          </Button>
        )
      })}
    </div>
  )
}

// Multi-select version: each option is its own tab stop and toggles on
// click / Space / Enter, with a tick so "chosen" isn't shown by colour alone.
function CheckList({ label, describedBy, options, values, onToggle }) {
  return (
    <div role="group" aria-label={label} aria-describedby={describedBy} className="flex flex-col gap-3">
      {options.map(opt => {
        const checked = values.includes(opt)
        return (
          <Button
            key={opt}
            variant="outline"
            role="checkbox"
            aria-checked={checked}
            onClick={() => onToggle(opt)}
            className={`w-full h-[52px] text-md transition-colors ${
              checked ? 'bg-primary! border-primary! text-white!' : ''
            }`}
          >
            <span aria-hidden="true" className={`inline-flex items-center justify-center size-5 rounded-[6px] border mr-1 text-[13px] leading-none ${
              checked ? 'border-white bg-white text-primary' : 'border-border-dashed'
            }`}>{checked ? '✓' : ''}</span>
            {opt}
          </Button>
        )
      })}
    </div>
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
        setError(errorMessage(res, 'Something went wrong.'))
      }
    } catch {
      setError('Something went wrong. Please try again.')
    }
    setLoading(false)
  }

  const slideVariants = {
    enter:  (dir) => ({ x: dir > 0 ? 40 : -40, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit:   (dir) => ({ x: dir > 0 ? -40 : 40, opacity: 0 }),
  }

  const isLast = currentStep === STEPS.length - 1
  const catMood = isLast ? 'Excited' : 'Happy'

  return (
    <div className="min-h-screen bg-bg flex justify-center px-5 py-8">
      <main className="w-full max-w-[480px] flex flex-col gap-6">
        <div className="relative flex items-center justify-center h-10">
          {currentStep > 0 && (
            <button
              type="button"
              onClick={goBack}
              className={`absolute left-0 h-10 px-2 text-base font-semibold text-muted cursor-pointer rounded-field ${focusRing}`}
            >
              ← Back
            </button>
          )}
          <ProgressDots current={currentStep} />
        </div>

        <div className="flex justify-center">
          <Character kind="cat" mood={catMood} size={120} />
        </div>

        <AnimatePresence mode="wait" custom={direction}>
          <motion.section
            key={currentStep}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            aria-labelledby="onboarding-question"
            className="flex flex-col gap-5"
          >
            <div className="text-center">
              <p className="text-sm font-semibold text-muted">Question {currentStep + 1} of {STEPS.length}</p>
              <h1 id="onboarding-question" className="text-lg font-bold text-ink mt-1">{step.question}</h1>
              {step.multi && <p id="onboarding-multi-hint" className="text-sm text-muted mt-1">Pick one or more</p>}
            </div>
            {step.multi ? (
              <CheckList
                label={step.question}
                describedBy="onboarding-multi-hint"
                options={step.options}
                values={selected}
                onToggle={selectOption}
              />
            ) : (
              <OptionList
                label={step.question}
                options={step.options}
                value={selected}
                onChange={selectOption}
              />
            )}
          </motion.section>
        </AnimatePresence>

        <div className="mt-auto flex flex-col gap-3 pt-4">
          {error && <p role="alert" className="text-sm font-semibold text-regret text-center">{error}</p>}
          <Button
            onClick={isLast ? handleFinish : goNext}
            disabled={!canAdvance || loading}
          >
            {loading ? 'Saving…' : 'Continue'}
          </Button>
        </div>
      </main>
    </div>
  )
}
