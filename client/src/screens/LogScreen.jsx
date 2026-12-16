import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { api } from '../api/client'
import Character from '../components/Character'
import { Button, ChipGroup } from '../components/ui'
import { focusRing } from '../components/ui/focus'

const CATEGORIES = [
  'Food & Dining', 'Groceries', 'Shopping', 'Transport',
  'Bills & Utilities', 'EMI & Loans', 'Health', 'Education',
  'Entertainment', 'Travel', 'Personal Care', 'Gifts', 'Other',
]

const MOODS = [
  'Happy', 'Stressed', 'Anxious', 'Bored', 'Sad',
  'Excited', 'Angry', 'Calm', 'Tired', 'Celebratory',
]

// What Fi's face and motion look like for each mood.
const FACE_CAPTIONS = {
  Calm:        'Calm: eyes closed, slow breathing',
  Happy:       'Happy: squinty smile, gentle bob',
  Celebratory: 'Celebratory: big grin, bouncing with sparkles',
  Excited:     "Excited: wide eyes, can't sit still",
  Stressed:    'Stressed: swirly eyes, shaking',
  Anxious:     'Anxious: wide eyes, jittery',
  Tired:       'Tired: heavy eyelids, sinking',
  Bored:       'Bored: blank stare, drifting',
  Sad:         'Sad: a small tear, sinking',
  Angry:       'Angry: gritted teeth, shaking',
}

const REGRET = '#B8325A'

function toLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

// "Today, 11:48 pm", "Yesterday, 9:05 am", "Mon 14 Dec, 7:30 pm"
const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
function friendlyWhen(value) {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return 'Pick a time'
  const startOf = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((startOf(new Date()) - startOf(d)) / 86400000)
  const day = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : dayFmt.format(d).replace(',', '')
  return `${day}, ${timeFmt.format(d)}`
}

// Digits and one decimal point, at most two decimals.
function cleanAmount(v) {
  const s = v.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')
  const [whole, dec] = s.split('.')
  return dec === undefined ? whole : `${whole}.${dec.slice(0, 2)}`
}

// ─── Pieces ───────────────────────────────────────────────────────────────────

function ChevronLeft() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  )
}

function FieldError({ id, children }) {
  if (!children) return null
  return <p id={id} className="text-sm font-semibold mt-2" style={{ color: REGRET }}>{children}</p>
}

function Tile({ label, htmlFor, children, className = '' }) {
  return (
    <div className={`relative bg-surface lg:bg-bg rounded-field px-4 py-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary ${className}`}>
      <label htmlFor={htmlFor} className="block text-xs text-muted">{label}</label>
      {children}
    </div>
  )
}

// ─── LogScreen ────────────────────────────────────────────────────────────────

export default function LogScreen() {
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const [amount,    setAmount]    = useState('')
  const [category,  setCategory]  = useState('')
  const [mood,      setMood]      = useState('')
  const [note,      setNote]      = useState('')
  const [dateTime,  setDateTime]  = useState(() => toLocalInputValue(new Date()))
  const [loading,   setLoading]   = useState(false)
  const [error,     setError]     = useState('')
  const [fieldError, setFieldError] = useState({ field: null, message: '' })
  const [celebrating, setCelebrating] = useState(false)
  const [showNudge,  setShowNudge]  = useState(false)
  const [nudgeData,  setNudgeData]  = useState(null)

  const amountRef = useRef(null)
  const categoryRef = useRef(null)
  const moodRef = useRef(null)

  // Autofocus the amount on desktop only (on phones it would pop the keyboard over Fi).
  useEffect(() => {
    if (window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches) amountRef.current?.focus()
  }, [])

  const faceMood = celebrating ? 'Celebratory' : (mood || 'Calm')

  // Fi does one celebratory bounce, then home.
  const celebrateThenGoHome = () => {
    setCelebrating(true)
    setTimeout(() => navigate('/dashboard'), reduceMotion ? 300 : 1000)
  }

  const flag = (field, message) => {
    setFieldError({ field, message })
    if (field === 'amount') amountRef.current?.focus()
    if (field === 'category') categoryRef.current?.focus()
    if (field === 'mood') moodRef.current?.querySelector('[tabindex="0"]')?.focus()
  }

  // Save stays enabled; problems are explained next to the field instead.
  const validate = () => {
    if (!amount || !(parseFloat(amount) > 0)) { flag('amount', 'Add an amount'); return false }
    if (!mood) { flag('mood', 'Pick how you felt'); return false }
    if (!category) { flag('category', 'Pick a category'); return false }
    setFieldError({ field: null, message: '' })
    return true
  }

  const errorFor = field => (fieldError.field === field ? fieldError.message : '')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (loading || celebrating) return
    if (!validate()) return
    setLoading(true)
    setError('')
    try {
      const transactionData = {
        amount:    parseFloat(amount),
        category,
        mood,
        date_time: new Date(dateTime).toISOString(),
        ...(note ? { note } : {}),
      }

      const user = JSON.parse(localStorage.getItem('user'))
      const nudgePref = user?.nudge_preference
      if (nudgePref === 'Nudge me in the moment') {
        const nudgeResult = await api.checkNudge(mood, category)
        if (nudgeResult?.should_nudge) {
          setNudgeData(nudgeResult)
          setShowNudge(true)
          setLoading(false)
          return
        }
      }

      const res = await api.logTransaction(transactionData)
      if (res?.message === 'Transaction logged') {
        celebrateThenGoHome()
      } else {
        setError(res?.detail || 'Could not log transaction.')
      }
    } catch {
      setError('Something went wrong. Please try again.')
    }
    setLoading(false)
  }

  const handleProceedAnyway = async () => {
    setShowNudge(false)
    setLoading(true)
    try {
      const result = await api.logTransaction({
        amount: parseFloat(amount),
        category,
        mood,
        note: note || undefined,
        date_time: new Date(dateTime).toISOString()
      })
      if (result?.message === 'Transaction logged') {
        celebrateThenGoHome()
      }
    } catch {
      setError('Something went wrong.')
    }
    setLoading(false)
  }

  const handleReconsider = () => {
    setShowNudge(false)
    setNudgeData(null)
  }

  const amountWidth = `${Math.max(1, amount.length) + 0.4}ch`

  // Phone: one column in the order Fi, amount, mood, fields, save.
  // >= 1024px: a 960px card; Fi + mood on the left, amount + fields + save on the right.
  // The two column wrappers are display:contents on phones so `order` can interleave them.
  return (
    <div className="min-h-screen md:min-h-0 bg-bg">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="app-column pt-4 pb-4 lg:max-w-[960px] lg:px-8 lg:py-8 lg:mt-4 lg:bg-surface lg:rounded-card lg:shadow-card"
      >
        {/* Top bar */}
        <div className="relative flex items-center justify-center h-11 mb-4">
          <button
            type="button"
            aria-label="Back"
            onClick={() => navigate(-1)}
            className={`absolute left-0 size-11 rounded-pill bg-surface lg:bg-bg text-ink flex items-center justify-center cursor-pointer ${focusRing}`}
          >
            <ChevronLeft />
          </button>
          <h1 className="text-[18px] font-semibold text-ink">Log a spend</h1>
        </div>

        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10 lg:items-start">
          {/* Left column (desktop) */}
          <div className="contents lg:flex lg:flex-col lg:gap-6">
            {/* Fi */}
            <div className="order-1 flex flex-col items-center gap-3">
              <Character kind="star" mood={faceMood} size={150} label={`Fi, feeling ${faceMood}`} />
              <p className="text-base font-semibold text-ink text-center mt-1" aria-live="polite">
                {FACE_CAPTIONS[faceMood]}
              </p>
            </div>

            {/* Mood */}
            <fieldset className="order-3 border-0 p-0 m-0 min-w-0">
              <legend id="mood-label" className="text-base font-semibold text-ink mb-3">How were you feeling?</legend>
              <div ref={moodRef}>
                <ChipGroup
                  label="How were you feeling?"
                  options={MOODS}
                  value={mood}
                  onChange={m => {
                    setMood(m)
                    if (fieldError.field === 'mood') setFieldError({ field: null, message: '' })
                  }}
                />
              </div>
              <FieldError id="mood-error">{errorFor('mood')}</FieldError>
            </fieldset>
          </div>

          {/* Right column (desktop) */}
          <div className="contents lg:flex lg:flex-col lg:gap-6">
            {/* Amount */}
            <div className="order-2 flex flex-col items-center">
              <label htmlFor="amount" className="text-sm text-muted">Amount</label>
              <div className="flex items-baseline justify-center mt-1 max-w-full">
                <span className="text-xl font-bold text-muted mr-1" aria-hidden="true">₹</span>
                <input
                  id="amount"
                  ref={amountRef}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0"
                  value={amount}
                  onChange={e => {
                    setAmount(cleanAmount(e.target.value))
                    if (fieldError.field === 'amount') setFieldError({ field: null, message: '' })
                  }}
                  aria-invalid={fieldError.field === 'amount'}
                  aria-describedby={fieldError.field === 'amount' ? 'amount-error' : undefined}
                  className="bg-transparent border-0 outline-none text-center text-2xl font-bold text-ink placeholder:text-subtle min-w-0 max-w-full rounded-field focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  style={{ width: amountWidth }}
                />
              </div>
              <FieldError id="amount-error">{errorFor('amount')}</FieldError>
            </div>

            {/* Category / When / Note */}
            <div className="order-4 flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Tile label="Category" htmlFor="category">
                    <select
                      id="category"
                      ref={categoryRef}
                      value={category}
                      onChange={e => {
                        setCategory(e.target.value)
                        if (fieldError.field === 'category') setFieldError({ field: null, message: '' })
                      }}
                      aria-invalid={fieldError.field === 'category'}
                      aria-describedby={fieldError.field === 'category' ? 'category-error' : undefined}
                      className="w-full appearance-none bg-transparent border-0 outline-none p-0 pr-5 mt-1 text-md font-semibold text-ink truncate cursor-pointer"
                    >
                      <option value="" disabled>Choose</option>
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <svg className="absolute right-4 bottom-4 text-muted pointer-events-none" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                  </Tile>
                  <FieldError id="category-error">{errorFor('category')}</FieldError>
                </div>

                <Tile label="When" htmlFor="when">
                  <p className="mt-1 text-md font-semibold text-ink truncate" aria-hidden="true">{friendlyWhen(dateTime)}</p>
                  {/* The native picker sits invisibly over the tile; the text above is what people read. */}
                  <input
                    id="when"
                    type="datetime-local"
                    value={dateTime}
                    onChange={e => setDateTime(e.target.value)}
                    onClick={e => e.currentTarget.showPicker?.()}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </Tile>
              </div>

              <Tile label="Note (optional)" htmlFor="note">
                <textarea
                  id="note"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="What triggered this spend?"
                  rows={2}
                  className="w-full bg-transparent border-0 outline-none p-0 mt-1 text-base text-ink placeholder:text-subtle resize-none"
                />
              </Tile>
            </div>

            {/* Save: pinned to the bottom on phones, in the flow on desktop */}
            <div className="order-5 sticky lg:static bottom-[calc(16px+env(safe-area-inset-bottom))] z-10">
              {error && (
                <p role="alert" className="text-sm font-semibold mb-2 text-center" style={{ color: REGRET }}>{error}</p>
              )}
              <Button type="submit" disabled={loading} aria-busy={loading || celebrating}>
                {celebrating ? 'Saved' : loading ? 'Saving…' : 'Save spend'}
              </Button>
            </div>
          </div>
        </div>
      </form>

      <AnimatePresence>
        {showNudge && nudgeData && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                position: 'fixed', inset: 0,
                background: 'rgba(22,19,28,0.4)',
                backdropFilter: 'blur(4px)',
                zIndex: 40
              }}
            />

            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: '40%' }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              style={{
                position: 'fixed', bottom: 0, left: 0, right: 0,
                height: '65%',
                background: 'var(--color-surface)',
                borderTop: '1px solid #6B647840',
                borderRadius: '24px 24px 0 0',
                zIndex: 50,
                padding: '0 32px 32px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center'
              }}
            >
              <div style={{
                width: 40, height: 4,
                background: '#6B647840',
                borderRadius: 2,
                margin: '16px auto 24px'
              }} />

              <p style={{
                fontFamily: 'var(--font-sans)',
                fontWeight: 700,
                fontSize: 12,
                color: 'var(--color-primary)',
                letterSpacing: '0.1em',
                marginBottom: 16
              }}>SPENDING PATTERN DETECTED</p>

              <motion.div
                animate={{ scale: [1, 1.1, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
                style={{
                  fontSize: 40,
                  fontFamily: 'var(--font-sans)',
                  color: 'var(--color-primary)',
                  marginBottom: 16,
                  filter: 'none'
                }}
              >
                {nudgeData.mood === 'Stressed' ? '⚡' :
                 nudgeData.mood === 'Happy' ? '★' :
                 nudgeData.mood === 'Calm' ? '☽' :
                 nudgeData.mood === 'Anxious' ? '!' :
                 nudgeData.mood === 'Sad' ? '▼' : '◆'}
              </motion.div>

              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                style={{
                  fontFamily: 'Manrope, system-ui, sans-serif',
                  fontSize: 16,
                  color: 'var(--color-ink)',
                  textAlign: 'center',
                  lineHeight: 1.8,
                  marginBottom: 8,
                  maxWidth: 400
                }}
              >
                The last <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{nudgeData.count} times</span> you felt{' '}
                <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{nudgeData.mood}</span>, you spent on{' '}
                <span style={{ color: 'var(--color-muted)', fontWeight: 600 }}>{nudgeData.category}</span> — averaging{' '}
                <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>₹{nudgeData.average_amount}</span> per transaction.
              </motion.p>

              <p style={{
                fontFamily: 'Manrope, system-ui, sans-serif',
                fontSize: 13,
                color: '#6B647870',
                fontStyle: 'italic',
                textAlign: 'center',
                marginBottom: 32
              }}>
                Just something to reflect on. 🌙
              </p>

              <div style={{ display: 'flex', gap: 12, width: '100%', maxWidth: 400 }}>
                <button
                  onClick={handleReconsider}
                  style={{
                    flex: 1, padding: '14px',
                    background: 'transparent',
                    border: '1px solid #6B647840',
                    borderRadius: 4,
                    color: 'var(--color-muted)',
                    fontFamily: 'var(--font-sans)',
                    fontWeight: 700,
                    fontSize: 12,
                    cursor: 'pointer'
                  }}
                >
                  ← RECONSIDER
                </button>
                <button
                  onClick={handleProceedAnyway}
                  style={{
                    flex: 1, padding: '14px',
                    background: 'var(--color-primary)',
                    border: 'none',
                    borderRadius: 4,
                    color: 'white',
                    fontFamily: 'var(--font-sans)',
                    fontWeight: 700,
                    fontSize: 12,
                    cursor: 'pointer'
                  }}
                >
                  LOG ANYWAY →
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
