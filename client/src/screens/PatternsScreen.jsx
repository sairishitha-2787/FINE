import { useState, useEffect, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
  AreaChart, Area,
} from 'recharts'
import { api } from '../api/client'
import LoadError from '../components/LoadError'
import { NoTransactions } from '../components/EmptyState'
import { Card } from '../components/ui'
import { ChartTooltip, MoodSwatch } from '../components/charts'
import { moodColor, X_AXIS, Y_AXIS, BASELINE, PLUM } from '../theme/chartStyle'
import { withReflections } from '../lib/reflections'
import { regretStats, regretSentence, treatSentence, percent } from '../lib/regret'

// ─── Constants ────────────────────────────────────────────────────────────────

const CHART_COLORS = ['#3B2559', '#B8325A', '#1F6E50', '#6B6478', '#8E6CC8', '#D97A9B', '#5B7FC7', '#C9A04A']

const DISCRETIONARY = ['Food & Dining', 'Shopping', 'Entertainment', 'Personal Care', 'Gifts', 'Other', 'Groceries']
const EMOTIONAL_MOODS = ['Stressed', 'Anxious', 'Angry', 'Sad']

const rupees = n => '₹' + Math.round(n).toLocaleString('en-IN')

// ─── Card pieces ──────────────────────────────────────────────────────────────

// Wide cards (charts) span both columns from 1024px.
const wide = 'lg:col-span-2'

function CardLabel({ children }) {
  return <h2 className="text-xs font-bold text-muted uppercase tracking-[0.08em] mb-4">{children}</h2>
}

// ─── Data hook ────────────────────────────────────────────────────────────────

function usePatternData(transactions) {
  return useMemo(() => {
    if (!transactions.length) return null

    const spendingByMood = Object.entries(
      transactions.reduce((acc, t) => { acc[t.mood] = (acc[t.mood] || 0) + t.amount; return acc }, {})
    ).map(([mood, amount]) => ({ mood, amount })).sort((a, b) => b.amount - a.amount)

    const frequencyByMood = Object.entries(
      transactions.reduce((acc, t) => { acc[t.mood] = (acc[t.mood] || 0) + 1; return acc }, {})
    ).map(([mood, count]) => ({ mood, count })).sort((a, b) => b.count - a.count)

    const spendingByCategory = Object.entries(
      transactions.reduce((acc, t) => { acc[t.category] = (acc[t.category] || 0) + t.amount; return acc }, {})
    ).map(([category, amount]) => ({ category, amount, name: category })).sort((a, b) => b.amount - a.amount)

    const moodCategoryPairs = transactions.reduce((acc, t) => {
      const key = `${t.mood}|${t.category}`
      acc[key] = (acc[key] || 0) + 1
      return acc
    }, {})
    const sortedPairs = Object.entries(moodCategoryPairs).sort((a, b) => b[1] - a[1])
    const [topMood, topCategory] = sortedPairs[0] ? sortedPairs[0][0].split('|') : ['', '']
    const [secondMood, secondCategory] = sortedPairs[1] ? sortedPairs[1][0].split('|') : ['', '']

    const timeline = Object.entries(
      transactions.reduce((acc, t) => {
        const date = new Date(t.date_time).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
        acc[date] = (acc[date] || 0) + t.amount
        return acc
      }, {})
    ).map(([date, amount]) => ({ date, amount }))

    const discretionaryTotal = transactions.filter(t => DISCRETIONARY.includes(t.category)).reduce((s, t) => s + t.amount, 0)
    const necessaryTotal     = transactions.filter(t => !DISCRETIONARY.includes(t.category)).reduce((s, t) => s + t.amount, 0)
    const totalSpend         = discretionaryTotal + necessaryTotal

    const emotionalTotal = transactions.filter(t => EMOTIONAL_MOODS.includes(t.mood)).reduce((s, t) => s + t.amount, 0)
    const calmTotal      = transactions.filter(t => !EMOTIONAL_MOODS.includes(t.mood)).reduce((s, t) => s + t.amount, 0)

    return {
      spendingByMood, frequencyByMood, spendingByCategory,
      topMood, topCategory, secondMood, secondCategory,
      timeline,
      discretionaryTotal, necessaryTotal, totalSpend,
      emotionalTotal, calmTotal,
      mostTriggering: frequencyByMood[0],
      mostExpensive:  spendingByMood[0],
    }
  }, [transactions])
}

// ─── Card 1 — Emotional Spending Map ─────────────────────────────────────────

function EmotionalSpendingMap({ data, showCharts }) {
  return (
    <Card className={wide}>
      <CardLabel>Emotional spending map</CardLabel>
      {showCharts ? (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data.spendingByMood} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            {/* Each bar is labelled with its mood on the x-axis, so colour is never the only signal. */}
            <XAxis dataKey="mood" {...X_AXIS} />
            <YAxis {...Y_AXIS} tickFormatter={rupees} />
            <Tooltip content={<ChartTooltip moods />} cursor={{ fill: BASELINE, opacity: 0.6 }} />
            <Bar dataKey="amount" radius={[8, 8, 0, 0]}>
              {data.spendingByMood.map(({ mood }) => (
                <Cell key={mood} fill={moodColor(mood)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <ul className="flex flex-wrap gap-3 list-none p-0 m-0">
          {data.spendingByMood.slice(0, 3).map(({ mood, amount }) => (
            <li key={mood} className="rounded-field border border-line px-4 py-3">
              <p className="flex items-center gap-2 text-xs font-bold text-primary">
                <MoodSwatch mood={mood} />{mood}
              </p>
              <p className="text-lg font-bold text-ink mt-1">{rupees(amount)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ─── Cards 2 & 3 — Most triggering / most expensive emotion ──────────────────

function MoodStatCard({ label, mood, value, unit, note }) {
  return (
    <Card>
      <CardLabel>{label}</CardLabel>
      <p className="flex items-center gap-2 text-md font-bold text-primary">
        <MoodSwatch mood={mood} size={12} />{mood}
      </p>
      <p className="mt-3">
        <span className="text-xl font-bold text-ink">{value}</span>
        {unit && <span className="text-xs text-muted ml-1.5">{unit}</span>}
      </p>
      <p className="text-xs text-muted mt-1">{note}</p>
    </Card>
  )
}

function MostTriggeringCard({ data }) {
  const { mostTriggering, frequencyByMood } = data
  const pct = mostTriggering ? ((mostTriggering.count / frequencyByMood.reduce((s, m) => s + m.count, 0)) * 100).toFixed(0) : 0
  return (
    <MoodStatCard
      label="Most triggering emotion"
      mood={mostTriggering?.mood}
      value={mostTriggering?.count}
      unit="times"
      note={`${pct}% of your spends`}
    />
  )
}

// ─── Card 2b — Regret triggers and happy treats (F11) ────────────────────────

function RateBar({ rate, color }) {
  return (
    <div aria-hidden="true" className="h-1 rounded-full bg-line mt-1.5 overflow-hidden">
      <div className="h-full rounded-full" style={{ width: percent(rate), backgroundColor: color, transition: 'width 0.6s ease' }} />
    </div>
  )
}

function RegretRow({ p, kind, showBar, showDetail }) {
  const regret = kind === 'regret'
  const color = regret ? 'var(--color-regret)' : 'var(--color-worth)'
  return (
    <li className="list-none py-2.5 border-t border-line">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
        <MoodSwatch mood={p.mood} size={10} />
        <span>{regret ? regretSentence(p) : treatSentence(p)}</span>
      </p>
      {showBar && <RateBar rate={regret ? p.rate : p.worthRate} color={color} />}
      {showDetail && (
        <p className="text-xs text-muted mt-1 ml-[18px]">
          {rupees(p.total)} across {p.answered} answered spends; {regret ? `${p.regret} marked Regret` : `${p.worth} marked Worth it`}.
        </p>
      )}
    </li>
  )
}

function RegretColumn({ title, rows, kind, showBar, showDetail, empty }) {
  return (
    <div>
      <CardLabel>{title}</CardLabel>
      {rows.length ? (
        <ul className="m-0 p-0">
          {rows.map(p => (
            <RegretRow key={`${p.mood}|${p.category}`} p={p} kind={kind} showBar={showBar} showDetail={showDetail} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </div>
  )
}

function RegretCard({ stats, style }) {
  const { regretTriggers, happyTreats, hasAnswers } = stats

  if (!hasAnswers) {
    return (
      <Card className={wide}>
        <CardLabel>Was it worth it?</CardLabel>
        <p className="text-md text-ink mb-3">Answer a few check-ins on Home to see what you regret.</p>
        <Link to="/dashboard" className="text-sm font-semibold text-primary">Go to Home →</Link>
      </Card>
    )
  }

  // Brief: one sentence. Visual adds bars, Detailed adds a line per row.
  if (style.brief) {
    const top = regretTriggers[0]
    return (
      <Card className={wide}>
        <CardLabel>Regret triggers</CardLabel>
        <p className="text-md font-semibold text-ink">
          {top ? `${regretSentence(top)}.` : 'Nothing you regret more often than not. Nice.'}
        </p>
      </Card>
    )
  }

  return (
    <Card className={wide}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <RegretColumn
          title="Regret triggers" rows={regretTriggers} kind="regret"
          showBar={style.visual} showDetail={style.detail}
          empty="Nothing you regret more often than not. Nice."
        />
        <RegretColumn
          title="Happy treats" rows={happyTreats} kind="worth"
          showBar={style.visual} showDetail={style.detail}
          empty="No clear favourites yet. Keep answering check-ins."
        />
      </div>
    </Card>
  )
}

// ─── Card 3 — Most expensive emotion ─────────────────────────────────────────

function MostExpensiveCard({ data }) {
  const { mostExpensive, totalSpend } = data
  const pct = mostExpensive && totalSpend ? ((mostExpensive.amount / totalSpend) * 100).toFixed(0) : 0
  return (
    <MoodStatCard
      label="Most expensive emotion"
      mood={mostExpensive?.mood}
      value={rupees(mostExpensive?.amount ?? 0)}
      note={`${pct}% of total spending`}
    />
  )
}

// ─── Card 4 — Pattern Story ───────────────────────────────────────────────────

function PatternStoryCard({ data }) {
  const { topMood, topCategory, secondMood, secondCategory } = data
  return (
    <Card>
      <CardLabel>Your pattern story</CardLabel>
      <p className="text-md text-ink leading-relaxed">
        When you feel <strong className="text-primary">{topMood}</strong>, you mostly spend on{' '}
        <strong>{topCategory}</strong>.
      </p>
      {secondMood && (
        <p className="text-sm text-muted leading-relaxed border-t border-line mt-4 pt-4">
          Your second pattern: {secondMood} → {secondCategory}
        </p>
      )}
    </Card>
  )
}

// ─── Card 5 — Spending by Category ───────────────────────────────────────────

function SpendingByCategoryCard({ data, showCharts }) {
  const { spendingByCategory, totalSpend } = data
  return (
    <Card className={wide}>
      <CardLabel>Spending by category</CardLabel>
      {showCharts ? (
        <div className="flex gap-5 items-center">
          <div className="basis-[55%] min-w-0">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={spendingByCategory}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius={60} outerRadius={90}
                  paddingAngle={2}
                  stroke="none"
                >
                  {spendingByCategory.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-lg font-bold text-ink">{rupees(totalSpend)}</p>
            <p className="text-xs text-muted mb-3">total</p>
            <ul className="flex flex-col gap-1.5 list-none p-0 m-0">
              {spendingByCategory.slice(0, 5).map(({ category, amount }, i) => (
                <li key={category} className="flex items-center gap-2 text-xs">
                  <span aria-hidden="true" className="size-2 rounded-sm shrink-0" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                  <span className="text-muted flex-1 truncate">{category}</span>
                  <span className="text-ink shrink-0">{rupees(amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <ol className="flex flex-col gap-2.5 list-none p-0 m-0">
          {spendingByCategory.slice(0, 5).map(({ category, amount }, i) => (
            <li key={category} className="flex items-center gap-3">
              <span className="text-xs text-primary w-4 shrink-0">0{i + 1}</span>
              <span className="text-sm text-ink flex-1 min-w-0 truncate">{category}</span>
              <span className="w-20 h-1 bg-line rounded-pill overflow-hidden" aria-hidden="true">
                <span className="block h-full rounded-pill" style={{ width: `${(amount / spendingByCategory[0].amount) * 100}%`, background: CHART_COLORS[i % CHART_COLORS.length] }} />
              </span>
              <span className="text-sm font-semibold text-ink w-16 text-right shrink-0">{rupees(amount)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

// ─── Card 6 — Spending Timeline ───────────────────────────────────────────────

function SpendingTimelineCard({ data, showCharts }) {
  const { timeline } = data
  const weeklySlice = (start, end) => timeline.slice(start, end).reduce((s, d) => s + d.amount, 0)
  const thisWeek = weeklySlice(0, 7)
  const lastWeek = weeklySlice(7, 14)
  const diff = thisWeek - lastWeek

  return (
    <Card className={wide}>
      <CardLabel>Spending timeline</CardLabel>
      {showCharts ? (
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={timeline} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="patternsAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={PLUM} stopOpacity={0.14} />
                <stop offset="100%" stopColor={PLUM} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="date" {...X_AXIS} />
            <YAxis {...Y_AXIS} tickFormatter={rupees} />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: BASELINE, strokeWidth: 2 }} />
            <Area type="monotone" dataKey="amount" stroke={PLUM} strokeWidth={2} fill="url(#patternsAreaFill)" dot={{ fill: PLUM, r: 3, strokeWidth: 0 }} activeDot={{ r: 5 }} />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <div className="flex flex-wrap items-end gap-10">
          {[
            { label: 'This week', value: thisWeek },
            { label: 'Last week', value: lastWeek },
          ].map(({ label, value }) => (
            <div key={label}>
              <p className="text-xs text-muted uppercase tracking-[0.08em]">{label}</p>
              <p className="text-xl font-bold text-ink">{rupees(value)}</p>
            </div>
          ))}
          <p className="text-md font-semibold pb-1" style={{ color: diff > 0 ? 'var(--color-regret)' : 'var(--color-worth)' }}>
            {diff > 0 ? '↑' : '↓'} {rupees(Math.abs(diff))}
          </p>
        </div>
      )}
    </Card>
  )
}

// ─── Cards 7 & 8 — Split bars ─────────────────────────────────────────────────

function SplitCard({ label, left, right, leftPct, note, className = '' }) {
  return (
    <Card className={className}>
      <CardLabel>{label}</CardLabel>
      <div className="flex justify-between gap-4 mb-4">
        {[left, right].map((side, i) => (
          <div key={side.label} className={i ? 'text-right' : ''}>
            <p className="text-xl font-bold" style={{ color: side.color }}>{side.value}</p>
            <p className="text-xs font-bold text-muted">{side.label}</p>
          </div>
        ))}
      </div>
      <div className="flex h-1.5 rounded-pill overflow-hidden" aria-hidden="true">
        <div style={{ width: `${leftPct}%`, background: left.color, transition: 'width 0.6s ease' }} />
        <div className="flex-1" style={{ background: right.color }} />
      </div>
      {note && <p className="text-xs text-muted mt-3">{note}</p>}
    </Card>
  )
}

function CalmVsEmotionalCard({ data }) {
  const { calmTotal, emotionalTotal, totalSpend } = data
  return (
    <SplitCard
      label="Calm vs emotional"
      left={{ label: 'calm', value: rupees(calmTotal), color: 'var(--color-muted)' }}
      right={{ label: 'emotional', value: rupees(emotionalTotal), color: PLUM }}
      leftPct={totalSpend ? (calmTotal / totalSpend) * 100 : 50}
    />
  )
}

function DiscretionaryCard({ data }) {
  const { discretionaryTotal, necessaryTotal, totalSpend } = data
  const discPct = totalSpend ? ((discretionaryTotal / totalSpend) * 100).toFixed(0) : 0
  const necPct  = totalSpend ? ((necessaryTotal / totalSpend) * 100).toFixed(0) : 0
  return (
    <SplitCard
      className={wide}
      label="Discretionary vs necessary"
      left={{ label: 'discretionary', value: `${discPct}%`, color: PLUM }}
      right={{ label: 'necessary', value: `${necPct}%`, color: 'var(--color-muted)' }}
      leftPct={discPct}
      note="Nudges apply to discretionary spending only"
    />
  )
}

// ─── PatternsScreen ───────────────────────────────────────────────────────────

export default function PatternsScreen() {
  const navigate = useNavigate()
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading]           = useState(true)
  const [loadError, setLoadError]       = useState('')

  const user               = JSON.parse(localStorage.getItem('user') || '{}')
  const communicationStyle = user?.communication_style || 'Brief'
  const showCharts         = communicationStyle.includes('Visual')
  const showDetail         = communicationStyle === 'Detailed' || communicationStyle === 'Visual + Detailed'
  const regretStyle        = { visual: showCharts, detail: showDetail, brief: !showCharts && !showDetail }

  useEffect(() => {
    api.getTransactions()
      // Merge in check-in answers kept locally when the reflection endpoint was missing (F10).
      .then(data => { setTransactions(withReflections(data?.transactions || [])) })
      .catch(err => setLoadError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const patternData = usePatternData(transactions)
  const regret      = useMemo(() => regretStats(transactions), [transactions])

  return (
    <div className="min-h-screen bg-bg">
      <main className="app-column pt-5 flex flex-col gap-6 md:max-w-none md:px-0 md:pt-0">
        <header className="flex items-baseline justify-between gap-3">
          <h1 className="text-xl font-bold text-ink">Patterns</h1>
          {!loading && !loadError && (
            <p className="text-sm text-muted">
              {transactions.length} spend{transactions.length === 1 ? '' : 's'}
            </p>
          )}
        </header>

        {loading && (
          <p aria-busy="true" className="text-base text-muted text-center pt-16">Loading your patterns…</p>
        )}

        {/* Error: never show an outage as "no patterns" */}
        {!loading && loadError && <LoadError message={loadError} />}

        {!loading && !loadError && !patternData && (
          <NoTransactions onLog={() => navigate('/log')} />
        )}

        {!loading && patternData && (
          <div className="grid grid-cols-1 lg:grid-cols-2 lg:grid-flow-row-dense gap-4">
            <EmotionalSpendingMap   data={patternData} showCharts={showCharts} />
            <MostTriggeringCard     data={patternData} />
            <RegretCard             stats={regret} style={regretStyle} />
            <MostExpensiveCard      data={patternData} />
            <PatternStoryCard       data={patternData} />
            <SpendingByCategoryCard data={patternData} showCharts={showCharts} />
            <SpendingTimelineCard   data={patternData} showCharts={showCharts} />
            <CalmVsEmotionalCard    data={patternData} />
            <DiscretionaryCard      data={patternData} />
          </div>
        )}
      </main>
    </div>
  )
}
