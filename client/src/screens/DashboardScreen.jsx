import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { api } from '../api/client'
import Character from '../components/Character'
import { Card, Button, Wordmark } from '../components/ui'
import useMediaQuery from '../hooks/useMediaQuery'

// ─── Formatting ───────────────────────────────────────────────────────────────

const money2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const money0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const dayTime = new Intl.DateTimeFormat('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit' })

const DAY = 24 * 60 * 60 * 1000

// ₹1,240 for whole rupees, ₹2,399.50 when there are paise
const formatAmount = n => (Number.isInteger(n) ? money0 : money2).format(n)

function getInitials(name = '') {
  return name.trim().split(/\s+/).filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2)
}

// Monday 00:00 local time of the week containing `ms`
function startOfWeek(ms) {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

const txTime = t => new Date(t.date_time).getTime()
const txKey = t => t.id ?? `${t.date_time}|${t.amount}|${t.category}`

// ─── Derived numbers (from the existing /transactions data) ───────────────────

function summarise(transactions, now) {
  const weekStart = startOfWeek(now)
  const lastWeekStart = weekStart - 7 * DAY
  const sameTimeLastWeek = now - 7 * DAY

  let thisWeek = 0
  let lastWeekToDate = 0
  const thisWeekTx = []

  for (const t of transactions) {
    const ms = txTime(t)
    const amount = Number(t.amount) || 0
    if (ms >= weekStart && ms <= now) {
      thisWeek += amount
      thisWeekTx.push(t)
    } else if (ms >= lastWeekStart && ms <= sameTimeLastWeek) {
      lastWeekToDate += amount
    }
  }

  // Compare against last week up to the same point in the week, so Monday isn't
  // judged against a full seven days. Hidden when there's nothing to compare to.
  const change = lastWeekToDate > 0
    ? Math.round(((thisWeek - lastWeekToDate) / lastWeekToDate) * 100)
    : null

  // Most common mood this week; ties go to the mood used most recently.
  const counts = {}
  const latest = {}
  for (const t of thisWeekTx) {
    counts[t.mood] = (counts[t.mood] || 0) + 1
    latest[t.mood] = Math.max(latest[t.mood] ?? 0, txTime(t))
  }
  const weekMood = Object.keys(counts).sort(
    (a, b) => counts[b] - counts[a] || latest[b] - latest[a]
  )[0] ?? 'Calm'

  return { thisWeek, change, weekMood }
}

// ─── Header ───────────────────────────────────────────────────────────────────

function Header({ user }) {
  return (
    <header className="flex items-center justify-between h-10">
      <Wordmark className="md:hidden" />
      <Link
        to="/settings"
        aria-label="Settings"
        className="ml-auto size-10 rounded-pill bg-primary text-white flex items-center justify-center text-base font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {getInitials(user?.name) || '·'}
      </Link>
    </header>
  )
}

// ─── Weekly total ─────────────────────────────────────────────────────────────

function ChangePill({ change }) {
  if (change === null) return null
  const down = change <= 0
  const text = change === 0
    ? 'Same as last week'
    : `${down ? '↓' : '↑'} ${Math.abs(change)}% vs last week`
  return (
    <span
      className="inline-flex items-center h-7 px-3 rounded-pill text-xs font-semibold mt-3"
      style={down ? { background: '#E3F4EA', color: '#1F6E50' } : { background: '#FCE4EC', color: '#B8325A' }}
    >
      {text}
    </span>
  )
}

function WeeklyTotal({ firstName, summary }) {
  const [rupees, paise] = money2.format(summary.thisWeek).split('.')
  // Very large totals step down a size so they never collide with the star.
  const big = rupees.length > 8
  const desktop = useMediaQuery('(min-width: 1024px)')
  const fiSize = desktop ? 160 : 112

  return (
    <section className="flex items-start gap-3" aria-label="This week's spending">
      <div className="flex-1 min-w-0">
        <p className="text-base text-muted">Hi {firstName}, this week</p>
        <p
          className={`font-bold text-ink leading-none tracking-tight mt-2 ${
            big ? 'text-[34px] lg:text-[44px]' : 'text-[44px] lg:text-[56px]'
          }`}
        >
          ₹{rupees}
          <span className="text-subtle" style={{ fontSize: big ? 22 : 28 }}>.{paise}</span>
        </p>
        <ChangePill change={summary.change} />
      </div>

      <div className="flex flex-col items-center shrink-0" style={{ width: fiSize }}>
        <Character kind="star" mood={summary.weekMood} size={fiSize} />
        <p className="text-xs text-muted mt-3 text-center">
          Fi feels {summary.weekMood.toLowerCase()} this week
        </p>
      </div>
    </section>
  )
}

// ─── "Was it worth it?" check-in ──────────────────────────────────────────────

const PIGGY = {
  'Worth it': { mood: 'Celebratory', line: 'Piggy loves a good buy' },
  Neutral:    { mood: 'Calm',        line: 'Fair enough, says Piggy' },
  Regret:     { mood: 'Sad',         line: 'Piggy will remember this one' },
  none:       { mood: 'Excited',     line: 'Piggy wants to know' },
}

const ANSWERS = [
  { label: 'Worth it', color: '#1F6E50' },
  { label: 'Neutral',  color: 'var(--color-ink)' },
  { label: 'Regret',   color: '#B8325A' },
]

const VISIBLE_ITEMS = 3

function CheckInItem({ tx, onAnswer, reduceMotion }) {
  const title = tx.note?.trim() || tx.category
  return (
    <motion.li
      layout={!reduceMotion}
      initial={false}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.2, ease: 'easeOut' }}
      className="overflow-hidden list-none"
    >
      <div className="border-t border-line py-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-md font-semibold text-ink truncate">{title}</p>
          <p className="text-md font-semibold text-ink shrink-0">₹{formatAmount(Number(tx.amount) || 0)}</p>
        </div>
        <p className="text-sm text-muted mt-1">
          {tx.category} · {tx.mood} · {dayTime.format(new Date(tx.date_time))}
        </p>
        <div className="flex gap-2 mt-3">
          {ANSWERS.map(a => (
            <Button
              key={a.label}
              variant="outline"
              className="flex-1 px-2"
              style={{ color: a.color }}
              onClick={() => onAnswer(tx, a.label)}
            >
              {a.label}
            </Button>
          ))}
        </div>
      </div>
    </motion.li>
  )
}

function CheckInCard({ pending, lastAnswer, onAnswer }) {
  const reduceMotion = useReducedMotion()
  const piggy = PIGGY[lastAnswer ?? 'none']
  const n = pending.length

  return (
    <Card as="section" aria-labelledby="checkin-title">
      <div className="flex items-center gap-3">
        <Character kind="piggy" mood={piggy.mood} size={52} />
        <div className="flex-1 min-w-0">
          <h2 id="checkin-title" className="text-lg font-bold text-ink leading-tight">Was it worth it?</h2>
          <p className="text-sm text-muted" aria-live="polite">{piggy.line}</p>
        </div>
        <p className="text-xs font-semibold text-muted shrink-0">
          {n > 0 ? `${n} to answer` : 'All done'}
        </p>
      </div>

      {n > 0 ? (
        <ul className="mt-4 p-0 m-0">
          <AnimatePresence initial={false}>
            {pending.slice(0, VISIBLE_ITEMS).map(tx => (
              <CheckInItem key={txKey(tx)} tx={tx} onAnswer={onAnswer} reduceMotion={reduceMotion} />
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <div className="flex items-center gap-4 border-t border-line mt-4 pt-4">
          <Character kind="cat" mood="Calm" size={64} />
          <p className="text-base text-muted">All caught up. Log a spend and check back in a day.</p>
        </div>
      )}
    </Card>
  )
}

// ─── Pattern insight ──────────────────────────────────────────────────────────

function PatternInsightCard({ sentence }) {
  return (
    <section
      className="rounded-card p-5"
      style={{ background: 'linear-gradient(160deg, #3A1F33, #120A10)', color: '#F7EEF4' }}
    >
      <p className="text-xs font-semibold uppercase tracking-[0.12em]" style={{ color: '#E9C9DA' }}>
        Your pattern
      </p>
      <p className="text-md font-semibold mt-2">{sentence}</p>
      <Link
        to="/patterns"
        className="inline-block text-base font-semibold mt-4 rounded-field focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB3CF]"
        style={{ color: '#FFB3CF' }}
      >
        See Patterns →
      </Link>
    </section>
  )
}

// ─── Recent spends (desktop right column) ─────────────────────────────────────

const RECENT_COUNT = 5

function RecentSpends({ transactions, className = '' }) {
  const recent = [...transactions].sort((a, b) => txTime(b) - txTime(a)).slice(0, RECENT_COUNT)
  return (
    <Card as="section" aria-labelledby="recent-title" className={className}>
      <div className="flex items-baseline justify-between">
        <h2 id="recent-title" className="text-lg font-bold text-ink">Recent spends</h2>
        <Link
          to="/transactions"
          className="text-sm font-semibold text-primary rounded-field focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          See all →
        </Link>
      </div>
      {recent.length === 0 ? (
        <p className="text-base text-muted mt-4">No spends yet. Log one and it shows up here.</p>
      ) : (
        <ul className="mt-2 p-0 m-0 list-none">
          {recent.map(tx => (
            <li key={txKey(tx)} className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
              <div className="min-w-0">
                <p className="text-base font-semibold text-ink truncate">{tx.note?.trim() || tx.category}</p>
                <p className="text-sm text-muted truncate">
                  {tx.category} · {tx.mood} · {dayTime.format(new Date(tx.date_time))}
                </p>
              </div>
              <p className="text-base font-semibold text-ink shrink-0">₹{formatAmount(Number(tx.amount) || 0)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// Layout: one column below 1024px, then 7 + 5 of a 12-column grid.
const GRID = 'flex flex-col gap-6 lg:grid lg:grid-cols-12 lg:items-start'
const LEFT = 'flex flex-col gap-6 lg:col-span-7'
// The right column only shows below 1024px when it has the pattern card in it.
const right = hasInsight => `flex-col gap-6 lg:col-span-5 lg:flex ${hasInsight ? 'flex' : 'hidden'}`

// ─── Loading / error ──────────────────────────────────────────────────────────

function Skeleton({ className = '', style }) {
  return <div className={`bg-line rounded-field motion-safe:animate-pulse ${className}`} style={style} />
}

function HomeSkeleton({ withInsight }) {
  return (
    <div aria-busy="true" aria-label="Loading your week" className={GRID}>
      <div className={LEFT}>
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-11 lg:h-14 w-48 lg:w-64 mt-3" />
            <Skeleton className="h-7 w-32 mt-3 rounded-pill" />
          </div>
          <Skeleton className="rounded-pill size-[112px] lg:size-40" />
        </div>
        <Skeleton className="h-64 rounded-card" />
      </div>
      <div className={right(withInsight)}>
        {withInsight && <Skeleton className="h-36 rounded-card" />}
        <Skeleton className="hidden lg:block h-72 rounded-card" />
      </div>
    </div>
  )
}

// Stand-in until the shared LoadError component (F3 / U5) exists.
function LoadError({ onRetry }) {
  return (
    <Card className="flex flex-col items-center text-center gap-3" role="alert">
      <Character kind="cat" mood="Sad" size={72} />
      <p className="text-md font-semibold text-ink">Couldn't load your week</p>
      <p className="text-sm text-muted">Check your connection and try again.</p>
      <Button variant="outline" onClick={onRetry}>Try again</Button>
    </Card>
  )
}

// ─── DashboardScreen ──────────────────────────────────────────────────────────

export default function DashboardScreen() {
  const [user] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'))
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [data, setData] = useState({ transactions: [], now: 0 })
  const [attempt, setAttempt] = useState(0)

  // Check-in answers live in this session only until F10 adds the data logic.
  const [answered, setAnswered] = useState(() => new Set())
  const [lastAnswer, setLastAnswer] = useState(null)

  useEffect(() => {
    let cancelled = false
    api.getTransactions()
      .then(res => {
        if (cancelled || res === undefined) return // undefined: 401, already redirecting
        if (!Array.isArray(res?.transactions)) { setStatus('error'); return }
        setData({ transactions: res.transactions, now: Date.now() })
        setStatus('ready')
      })
      .catch(() => { if (!cancelled) setStatus('error') })
    return () => { cancelled = true }
  }, [attempt])

  const retry = () => {
    setStatus('loading')
    setAttempt(a => a + 1)
  }

  const summary = useMemo(() => summarise(data.transactions, data.now), [data])

  // Placeholder for F10: spends from the last 7 days that are at least a day old.
  const pending = useMemo(() => data.transactions.filter(t => {
    const ms = txTime(t)
    return ms <= data.now - DAY && ms >= data.now - 7 * DAY && !answered.has(txKey(t))
  }), [data, answered])

  const answer = (tx, label) => {
    setAnswered(prev => new Set(prev).add(txKey(tx)))
    setLastAnswer(label)
  }

  // F11 (regret rate) isn't built yet, so the pattern card stays hidden.
  const insightSentence = null

  const firstName = user?.name?.trim().split(/\s+/)[0] || 'there'

  return (
    <div className="min-h-screen bg-bg">
      {/* Phone: 430px column. 768-1023px: one 720px column. >= 1024px: 12-column grid. */}
      <main className="app-column pt-5 flex flex-col gap-6 md:max-w-[720px] md:px-0 md:pt-0 lg:max-w-none">
        <Header user={user} />

        {status === 'loading' && <HomeSkeleton withInsight={Boolean(insightSentence)} />}

        {status === 'error' && <LoadError onRetry={retry} />}

        {status === 'ready' && (
          <div className={GRID}>
            <div className={LEFT}>
              <WeeklyTotal firstName={firstName} summary={summary} />
              <CheckInCard pending={pending} lastAnswer={lastAnswer} onAnswer={answer} />
            </div>
            <div className={right(Boolean(insightSentence))}>
              {insightSentence && <PatternInsightCard sentence={insightSentence} />}
              <RecentSpends transactions={data.transactions} className="hidden lg:block" />
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
