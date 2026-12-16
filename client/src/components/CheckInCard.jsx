import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import Character from './Character'
import { Card, Button } from './ui'
import { REFLECTION_VALUE, pendingCheckIns, saveReflection } from '../lib/reflections'

// "Was it worth it?" check-in on Home (tracker F10; look from U3).
// Asks about discretionary spends that are at least a day old and unanswered.

const VISIBLE_ITEMS = 3
const SAVED_MS = 1600

const money2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const money0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const dayTime = new Intl.DateTimeFormat('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit' })
const formatAmount = n => (Number.isInteger(n) ? money0 : money2).format(n)

const PIGGY = {
  'Worth it': { mood: 'Celebratory', line: 'Piggy loves a good buy' },
  Neutral:    { mood: 'Calm',        line: 'Fair enough, says Piggy' },
  Regret:     { mood: 'Sad',         line: 'Piggy will remember this one' },
  none:       { mood: 'Excited',     line: 'Piggy wants to know' },
}

const ANSWERS = [
  { label: 'Worth it', color: 'var(--color-worth)' },
  { label: 'Neutral',  color: 'var(--color-ink)' },
  { label: 'Regret',   color: 'var(--color-regret)' },
]

function CheckInItem({ tx, state, onAnswer, reduceMotion }) {
  const title = tx.note?.trim() || tx.category
  const saving = state?.status === 'saving'
  const failed = state?.status === 'failed'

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
          {[tx.note?.trim() && tx.category, tx.mood, dayTime.format(new Date(tx.date_time))].filter(Boolean).join(' · ')}
        </p>
        <div className="flex gap-2 mt-3" role="group" aria-label={`Was ${title} worth it?`}>
          {ANSWERS.map(a => (
            <Button
              key={a.label}
              variant="outline"
              className="flex-1 px-1.5 whitespace-nowrap"
              style={{ color: a.color }}
              disabled={saving}
              aria-pressed={state?.label === a.label}
              onClick={() => onAnswer(tx, a.label)}
            >
              {a.label}
            </Button>
          ))}
        </div>
        {failed && (
          <button
            type="button"
            onClick={() => onAnswer(tx, state.label)}
            className="mt-2 text-sm font-semibold cursor-pointer underline underline-offset-2"
            style={{ color: 'var(--color-regret)' }}
          >
            Not saved, tap to retry
          </button>
        )}
      </div>
    </motion.li>
  )
}

export default function CheckInCard({ transactions, now, onAnswered }) {
  const reduceMotion = useReducedMotion()
  const [done, setDone] = useState(() => new Set())   // ids answered this session
  const [items, setItems] = useState({})               // id -> { status, label }
  const [lastAnswer, setLastAnswer] = useState(null)
  const [saved, setSaved] = useState(false)
  const savedTimer = useRef(null)

  useEffect(() => () => clearTimeout(savedTimer.current), [])

  const pending = useMemo(
    () => pendingCheckIns(transactions, now).filter(t => !done.has(t.id)),
    [transactions, now, done]
  )

  const answer = async (tx, label) => {
    setItems(prev => ({ ...prev, [tx.id]: { status: 'saving', label } }))
    try {
      await saveReflection(tx.id, REFLECTION_VALUE[label])
      setDone(prev => new Set(prev).add(tx.id))
      setLastAnswer(label)
      setSaved(true)
      clearTimeout(savedTimer.current)
      savedTimer.current = setTimeout(() => setSaved(false), SAVED_MS)
      onAnswered?.(tx, REFLECTION_VALUE[label])
    } catch {
      setItems(prev => ({ ...prev, [tx.id]: { status: 'failed', label } }))
    }
  }

  const piggy = PIGGY[lastAnswer ?? 'none']
  const n = pending.length

  return (
    <Card as="section" aria-labelledby="checkin-title">
      <div className="flex items-center gap-3">
        <Character kind="piggy" mood={piggy.mood} size={52} />
        <div className="flex-1 min-w-0">
          <h2 id="checkin-title" className="text-lg font-bold text-ink leading-tight">Was it worth it?</h2>
          <p className="text-sm text-muted" aria-live="polite">{saved ? 'Saved' : piggy.line}</p>
        </div>
        <p className="text-xs font-semibold text-muted shrink-0">
          {n > 0 ? `${n} to answer` : 'All done'}
        </p>
      </div>

      {n > 0 ? (
        <ul className="mt-4 p-0 m-0">
          <AnimatePresence initial={false}>
            {pending.slice(0, VISIBLE_ITEMS).map(tx => (
              <CheckInItem
                key={tx.id}
                tx={tx}
                state={items[tx.id]}
                onAnswer={answer}
                reduceMotion={reduceMotion}
              />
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
