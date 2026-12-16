import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
  AreaChart, Area,
} from 'recharts'
import { api } from '../api/client'
import Character from '../components/Character'
import LoadError from '../components/LoadError'
import EmptyState from '../components/EmptyState'
import { Card } from '../components/ui'
import { focusRing } from '../components/ui/focus'
import { ChartTooltip, MoodSwatch } from '../components/charts'
import { moodColor, X_AXIS, Y_AXIS, BASELINE, PLUM } from '../theme/chartStyle'

// ─── Constants ────────────────────────────────────────────────────────────────

const CHART_COLORS = ['#3B2559', '#B8325A', '#1F6E50', '#6B6478', '#8E6CC8', '#D97A9B', '#5B7FC7', '#C9A04A']

const TABS = ['OVERVIEW', 'EMOTIONS', 'CATEGORIES', 'IMPROVEMENTS']
const TAB_LABELS = { OVERVIEW: 'Overview', EMOTIONS: 'Emotions', CATEGORIES: 'Categories', IMPROVEMENTS: 'Improvements' }

const rupees = n => '₹' + Math.round(n).toLocaleString('en-IN')

// A spend the user marked "Worth it" in the check-in.
// 'worth_it' is the stored value (seed script, PATCH /transactions/{id}/reflection);
// 'Worth it' is the check-in button label, accepted too.
const WORTH_IT_VALUES = ['worth_it', 'Worth it']
const isWorthIt = t => WORTH_IT_VALUES.includes(t.reflection)

const MAX_DRAWN_LEAVES = 6

function sproutMood(n) {
  if (n === 0) return 'Tired'
  if (n <= 2) return 'Calm'
  return 'Happy'
}

// ─── Date helpers ─────────────────────────────────────────────────────────────

function getWeekRange() {
  const now = new Date()
  const day = now.getDay()
  const monday = new Date(now)
  monday.setDate(now.getDate() - (day === 0 ? 6 : day - 1))
  monday.setHours(0, 0, 0, 0)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  sunday.setHours(23, 59, 59, 999)
  return { monday, sunday }
}

function getLastWeekRange() {
  const { monday } = getWeekRange()
  const lastMonday = new Date(monday)
  lastMonday.setDate(monday.getDate() - 7)
  const lastSunday = new Date(lastMonday)
  lastSunday.setDate(lastMonday.getDate() + 6)
  lastSunday.setHours(23, 59, 59, 999)
  return { monday: lastMonday, sunday: lastSunday }
}

function fmtDate(d) {
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

// ─── Shared UI ────────────────────────────────────────────────────────────────

const wide = 'lg:col-span-2'

function CardLabel({ children }) {
  return <h3 className="text-xs font-bold text-muted uppercase tracking-[0.08em] mb-4">{children}</h3>
}

// ─── Sprout header ────────────────────────────────────────────────────────────

function SproutCard({ worthItCount, weekBadge }) {
  const n = worthItCount
  return (
    <Card as="section" aria-labelledby="sprout-title" className="flex items-center gap-5">
      <Character
        kind="sprout"
        size={96}
        mood={sproutMood(n)}
        leaves={Math.min(n, MAX_DRAWN_LEAVES)}
        label={`Sprout with ${Math.min(n, MAX_DRAWN_LEAVES)} leaves, feeling ${sproutMood(n)}`}
      />
      <div className="min-w-0">
        <p className="text-xs text-muted">{weekBadge}</p>
        {n === 0 ? (
          <>
            <h2 id="sprout-title" className="text-lg font-bold text-ink leading-snug mt-1">No leaves yet.</h2>
            <p className="text-sm text-muted mt-1">Mark a buy as Worth it to help Sprout grow.</p>
          </>
        ) : (
          <>
            <h2 id="sprout-title" className="text-lg font-bold text-ink leading-snug mt-1">
              Sprout grew {n} {n === 1 ? 'leaf' : 'leaves'} this week
            </h2>
            <p className="text-sm text-muted mt-1">One leaf for every buy you were glad about.</p>
          </>
        )}
      </div>
    </Card>
  )
}

// ─── Hero section ─────────────────────────────────────────────────────────────

function HeroCard({ thisWeekTotal, lastWeekTotal, weekChange, isImprovement, topEmotion, thisWeekTx, detailed }) {
  return (
    <Card as="section" aria-label="This week's total">
      <p className="text-base text-muted">This week you spent</p>
      <p className="text-2xl font-bold text-ink leading-none tracking-tight mt-2">{rupees(thisWeekTotal)}</p>

      {weekChange !== null && (
        <p className="text-base font-semibold mt-3" style={{ color: isImprovement ? 'var(--color-worth)' : 'var(--color-regret)' }}>
          {isImprovement ? '↓' : '↑'} {Math.abs(weekChange)}% {isImprovement ? 'less' : 'more'} than this time last week
        </p>
      )}

      {topEmotion && (
        <p className="flex items-center gap-2 text-sm text-muted mt-2">
          Top trigger: <MoodSwatch mood={topEmotion[0]} /> {topEmotion[0]}
        </p>
      )}

      {detailed && (
        <div className="border-t border-line mt-4 pt-4">
          <div className="flex gap-8">
            {[['This week', thisWeekTotal], ['Same days last week', lastWeekTotal]].map(([label, value]) => (
              <div key={label}>
                <p className="text-xs font-bold text-muted uppercase tracking-[0.08em]">{label}</p>
                <p className="text-lg font-bold text-ink mt-1">{rupees(value)}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted mt-3">
            {thisWeekTx.length} transaction{thisWeekTx.length !== 1 ? 's' : ''} this week
          </p>
        </div>
      )}
    </Card>
  )
}

// ─── Coach card (F7) ──────────────────────────────────────────────────────────

const coachCacheKey = monday => {
  const d = new Date(monday)
  const pad = n => String(n).padStart(2, '0')
  return `fine_coach_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function readCachedNote(key) {
  try { return JSON.parse(sessionStorage.getItem(key) || 'null')?.note ?? null } catch { return null }
}

function CoachCard() {
  // Cached per week in sessionStorage, so switching tabs doesn't fetch again.
  const cacheKey = coachCacheKey(getWeekRange().monday)
  const [note, setNote]     = useState(() => readCachedNote(cacheKey))
  const [status, setStatus] = useState(() => (note ? 'ready' : 'loading'))
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (status !== 'loading') return
    let cancelled = false
    api.getCoachNote()
      .then(res => {
        if (cancelled || res === undefined) return
        if (typeof res?.note !== 'string' || !res.note.trim()) throw new Error('empty note')
        sessionStorage.setItem(cacheKey, JSON.stringify(res))
        setNote(res.note)
        setStatus('ready')
      })
      .catch(() => { if (!cancelled) setStatus('error') })
    return () => { cancelled = true }
  }, [status, attempt, cacheKey])

  const retry = () => { setStatus('loading'); setAttempt(a => a + 1) }
  return (
    <Card className="lg:col-span-2">
      <CardLabel>Your FINE coach</CardLabel>
      {status === 'loading' && (
        <div aria-busy="true" aria-label="Loading your coach note">
          {['100%', '92%', '64%'].map(w => (
            <div key={w} className="h-3 rounded-full bg-line mb-2.5 motion-safe:animate-pulse" style={{ width: w }} />
          ))}
        </div>
      )}
      {status === 'ready' && note.split(/\n\s*\n/).map((para, i) => (
        <p key={i} className="text-md text-ink leading-relaxed mb-2.5 last:mb-0">{para.trim()}</p>
      ))}
      {status === 'error' && (
        <p className="text-md text-muted" role="status">
          Your coach note isn&apos;t ready.{' '}
          <button
            type="button"
            onClick={retry}
            className={`font-semibold text-primary underline underline-offset-2 cursor-pointer rounded-sm ${focusRing}`}
          >
            Try again
          </button>
        </p>
      )}
    </Card>
  )
}

// ─── Tab: Overview ────────────────────────────────────────────────────────────

function OverviewTab({ topEmotion, topCategory, thisWeekTx }) {
  const timeline = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    const byDay = thisWeekTx.reduce((acc, t) => {
      const idx = (new Date(t.date_time).getDay() + 6) % 7
      acc[idx] = (acc[idx] || 0) + t.amount
      return acc
    }, {})
    // Days still ahead this week have no value, so the line stops at today
    // instead of dropping to ₹0.
    const today = (new Date().getDay() + 6) % 7
    return days.map((day, i) => ({ day, amount: i > today ? null : (byDay[i] || 0) }))
  }, [thisWeekTx])

  const topEmotionCount = thisWeekTx.filter(t => t.mood === topEmotion?.[0]).length
  const topCategoryCount = thisWeekTx.filter(t => t.category === topCategory?.[0]).length
  const topEmotionAvg = topEmotionCount > 0 ? (topEmotion[1] / topEmotionCount) : 0

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <CoachCard />
      <Card>
        <CardLabel>Top emotion</CardLabel>
        {topEmotion ? (
          <>
            <p className="flex items-center gap-2 text-md font-bold text-primary">
              <MoodSwatch mood={topEmotion[0]} size={12} />{topEmotion[0]}
            </p>
            <p className="text-xl font-bold text-ink mt-2">{rupees(topEmotion[1])}</p>
            <p className="text-xs text-muted">{rupees(topEmotionAvg)} avg per transaction</p>
          </>
        ) : (
          <p className="text-sm text-muted">No data</p>
        )}
      </Card>

      <Card>
        <CardLabel>Top category</CardLabel>
        {topCategory ? (
          <>
            <p className="text-md font-bold text-primary">{topCategory[0]}</p>
            <p className="text-xl font-bold text-ink mt-2">{rupees(topCategory[1])}</p>
            <p className="text-xs text-muted">
              {topCategoryCount} transaction{topCategoryCount !== 1 ? 's' : ''}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted">No data</p>
        )}
      </Card>

      <Card className={wide}>
        <CardLabel>This week's spending</CardLabel>
        <ResponsiveContainer width="100%" height={180}>
          <AreaChart data={timeline} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="weekAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={PLUM} stopOpacity={0.14} />
                <stop offset="100%" stopColor={PLUM} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="day" {...X_AXIS} />
            <YAxis {...Y_AXIS} tickFormatter={rupees} />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: BASELINE, strokeWidth: 2 }} />
            <Area type="monotone" dataKey="amount" stroke={PLUM} strokeWidth={2} fill="url(#weekAreaFill)" dot={{ fill: PLUM, r: 3, strokeWidth: 0 }} activeDot={{ r: 5 }} />
          </AreaChart>
        </ResponsiveContainer>
      </Card>
    </div>
  )
}

// ─── Tab: Emotions ────────────────────────────────────────────────────────────

function ListRow({ swatch, label, count, amount }) {
  return (
    <li className="ui-card flex items-center gap-3 bg-surface rounded-field shadow-card px-4 py-3">
      {swatch}
      <span className="text-base text-ink flex-1 min-w-0 truncate">{label}</span>
      <span className="text-xs text-muted">{count}×</span>
      <span className="text-base font-semibold text-primary w-[72px] text-right">{rupees(amount)}</span>
    </li>
  )
}

function EmotionsTab({ emotionTotals, thisWeekTx }) {
  const data = Object.entries(emotionTotals)
    .map(([mood, amount]) => ({ mood, amount }))
    .sort((a, b) => b.amount - a.amount)

  const countByMood = thisWeekTx.reduce((acc, t) => {
    acc[t.mood] = (acc[t.mood] || 0) + 1
    return acc
  }, {})

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <Card className={wide}>
        <CardLabel>Spending by emotion</CardLabel>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <XAxis dataKey="mood" {...X_AXIS} />
            <YAxis {...Y_AXIS} tickFormatter={rupees} />
            <Tooltip content={<ChartTooltip moods />} cursor={{ fill: BASELINE, opacity: 0.6 }} />
            <Bar dataKey="amount" radius={[8, 8, 0, 0]}>
              {data.map(({ mood }) => <Cell key={mood} fill={moodColor(mood)} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <ul className="flex flex-col gap-2 lg:col-span-2 lg:grid lg:grid-cols-2 list-none p-0 m-0">
        {data.map(({ mood, amount }) => (
          <ListRow key={mood} swatch={<MoodSwatch mood={mood} size={12} />} label={mood} count={countByMood[mood] || 0} amount={amount} />
        ))}
      </ul>
    </div>
  )
}

// ─── Tab: Categories ──────────────────────────────────────────────────────────

function CategoriesTab({ categoryTotals, thisWeekTx }) {
  const data = Object.entries(categoryTotals)
    .map(([category, amount]) => ({ category, amount, name: category }))
    .sort((a, b) => b.amount - a.amount)

  const countByCat = thisWeekTx.reduce((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + 1
    return acc
  }, {})

  const total = data.reduce((s, d) => s + d.amount, 0)
  const dot = i => (
    <span aria-hidden="true" className="size-2 rounded-sm shrink-0" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
  )

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <Card className={wide}>
        <CardLabel>Spending by category</CardLabel>
        <div className="flex gap-4 items-center">
          <div className="basis-1/2 min-w-0">
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={data} dataKey="amount" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2} stroke="none">
                  {data.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-lg font-bold text-ink">{rupees(total)}</p>
            <p className="text-xs text-muted mb-3">total</p>
            <ul className="flex flex-col gap-2 list-none p-0 m-0">
              {data.slice(0, 5).map(({ category, amount }, i) => (
                <li key={category} className="flex items-center gap-2 text-xs">
                  {dot(i)}
                  <span className="text-muted flex-1 truncate">{category}</span>
                  <span className="text-ink shrink-0">{rupees(amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Card>

      <ul className="flex flex-col gap-2 lg:col-span-2 lg:grid lg:grid-cols-2 list-none p-0 m-0">
        {data.map(({ category, amount }, i) => (
          <ListRow key={category} swatch={dot(i)} label={category} count={countByCat[category] || 0} amount={amount} />
        ))}
      </ul>
    </div>
  )
}

// ─── Tab: Improvements ───────────────────────────────────────────────────────

function ImprovementsTab({ improvements }) {
  if (improvements.length === 0) {
    return (
      <Card className="text-center">
        <p className="text-md font-bold text-ink">No comparison yet</p>
        <p className="text-base text-muted mt-1">Keep logging and next week you'll see where you spent less.</p>
      </Card>
    )
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <p className="lg:col-span-2 text-sm font-bold text-worth">You made progress this week</p>

      {improvements.map(({ category, thisWeek, lastWeek, saved }) => (
        <Card key={category}>
          <p className="text-sm font-bold text-primary">{category}</p>
          <div className="flex gap-6 mt-3">
            <div>
              <p className="text-xs text-muted uppercase tracking-[0.06em]">This week</p>
              <p className="text-lg font-bold text-ink">{rupees(thisWeek)}</p>
            </div>
            <div>
              <p className="text-xs text-muted uppercase tracking-[0.06em]">Last week</p>
              <p className="text-lg font-bold text-subtle line-through">{rupees(lastWeek)}</p>
            </div>
          </div>
          <p className="text-base font-semibold text-worth mt-3">↓ You saved {rupees(saved)}</p>
        </Card>
      ))}
    </div>
  )
}

// ─── WeeklyReportScreen ───────────────────────────────────────────────────────

export default function WeeklyReportScreen() {
  const navigate = useNavigate()
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading]           = useState(true)
  const [loadError, setLoadError]       = useState('')
  const [activeTab, setActiveTab]       = useState('overview')

  const user               = JSON.parse(localStorage.getItem('user') || '{}')
  const communicationStyle = user?.communication_style || 'Brief'
  const isDetailed         = ['Detailed', 'Visual + Detailed', 'Visual'].includes(communicationStyle)

  useEffect(() => {
    api.getTransactions()
      .then(data => setTransactions(data?.transactions || []))
      .catch(err => setLoadError(err.message))
      .finally(() => setLoading(false))
  }, [])

  // ─── Computed data ───────────────────────────────────────────────────────────

  const { monday, sunday }             = getWeekRange()
  const { monday: lastMonday } = getLastWeekRange()

  const thisWeekTx = transactions.filter(t => {
    const d = new Date(t.date_time)
    return d >= monday && d <= sunday
  })

  // Compare with last week up to this same point in the week (as Home does), so a
  // Wednesday isn't judged against seven full days.
  const sameTimeLastWeek = new Date()
  sameTimeLastWeek.setDate(sameTimeLastWeek.getDate() - 7)
  const lastWeekTx = transactions.filter(t => {
    const d = new Date(t.date_time)
    return d >= lastMonday && d <= sameTimeLastWeek
  })

  const thisWeekTotal = thisWeekTx.reduce((sum, t) => sum + t.amount, 0)
  const lastWeekTotal = lastWeekTx.reduce((sum, t) => sum + t.amount, 0)
  const weekChange    = lastWeekTotal > 0
    ? Math.round((thisWeekTotal - lastWeekTotal) / lastWeekTotal * 100)
    : null
  const isImprovement = thisWeekTotal < lastWeekTotal

  const emotionTotals = thisWeekTx.reduce((acc, t) => {
    acc[t.mood] = (acc[t.mood] || 0) + t.amount
    return acc
  }, {})
  const topEmotion = Object.entries(emotionTotals).sort((a, b) => b[1] - a[1])[0]

  const categoryTotals = thisWeekTx.reduce((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + t.amount
    return acc
  }, {})
  const topCategory = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1])[0]

  const lastWeekCategoryTotals = lastWeekTx.reduce((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + t.amount
    return acc
  }, {})
  const improvements = Object.entries(categoryTotals)
    .filter(([cat, amt]) => lastWeekCategoryTotals[cat] && amt < lastWeekCategoryTotals[cat])
    .map(([cat, amt]) => ({
      category: cat,
      thisWeek: amt,
      lastWeek: lastWeekCategoryTotals[cat],
      saved: lastWeekCategoryTotals[cat] - amt,
    }))

  const weekBadge = `${fmtDate(monday)} — ${fmtDate(sunday)}`

  const worthItCount = thisWeekTx.filter(isWorthIt).length

  const tabKey = activeTab.toLowerCase()

  return (
    <div className="min-h-screen bg-bg">
      <main className="app-column pt-5 flex flex-col gap-6 md:max-w-[720px] md:px-0 md:pt-0 lg:max-w-none">
        <h1 className="text-xl font-bold text-ink">Weekly report</h1>

        {loading && (
          <p aria-busy="true" className="text-base text-muted text-center pt-16">Loading your week…</p>
        )}

        {/* Error: never show an outage as "no transactions this week" */}
        {!loading && loadError && <LoadError message={loadError} />}

        {!loading && !loadError && (
          <SproutCard worthItCount={worthItCount} weekBadge={weekBadge} />
        )}

        {!loading && !loadError && thisWeekTx.length === 0 && (
          <EmptyState
            mood="Calm"
            title="No spends this week"
            body="Log a spend and your weekly report fills in."
            action={{ label: 'Log a spend', onClick: () => navigate('/log') }}
          />
        )}

        {!loading && !loadError && thisWeekTx.length > 0 && (
          <>
            <HeroCard
              thisWeekTotal={thisWeekTotal}
              lastWeekTotal={lastWeekTotal}
              weekChange={weekChange}
              isImprovement={isImprovement}
              topEmotion={topEmotion}
              thisWeekTx={thisWeekTx}
              detailed={isDetailed}
            />

            <div role="tablist" aria-label="Report sections" className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
              {TABS.map(tab => {
                const key = tab.toLowerCase()
                const active = activeTab === key
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    id={`tab-${key}`}
                    aria-selected={active}
                    aria-controls="report-panel"
                    onClick={() => setActiveTab(key)}
                    className={`h-10 px-4 rounded-pill border text-base font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      active ? 'bg-primary border-primary text-white' : 'bg-surface border-border text-muted'
                    } ${focusRing}`}
                  >
                    {TAB_LABELS[tab]}
                  </button>
                )
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                id="report-panel"
                role="tabpanel"
                aria-labelledby={`tab-${tabKey}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                {tabKey === 'overview' && (
                  <OverviewTab topEmotion={topEmotion} topCategory={topCategory} thisWeekTx={thisWeekTx} />
                )}
                {tabKey === 'emotions' && (
                  <EmotionsTab emotionTotals={emotionTotals} thisWeekTx={thisWeekTx} />
                )}
                {tabKey === 'categories' && (
                  <CategoriesTab categoryTotals={categoryTotals} thisWeekTx={thisWeekTx} />
                )}
                {tabKey === 'improvements' && (
                  <ImprovementsTab improvements={improvements} />
                )}
              </motion.div>
            </AnimatePresence>
          </>
        )}
      </main>
    </div>
  )
}
