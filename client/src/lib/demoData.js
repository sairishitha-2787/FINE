import { api } from '../api/client'
import { saveReflection } from './reflections'
import seed from '../demo/seed.json'

// Load demo data (tracker F7). seed.json comes from
// `python data/scripts/seed_demo.py --out seed.json` (A2), trimmed to the API fields.

const DAY = 24 * 60 * 60 * 1000

export const DEMO_ROW_COUNT = seed.length

const localDay = ms => {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

// Moves the seed forward by whole days so its newest day is today. Whole days keep
// each spend's time of day (the late-night shopping stays late at night). Anything
// that would land later than now moves back one more day.
export function shiftedSeed(now = Date.now()) {
  const newest = Math.max(...seed.map(r => Date.parse(r.date_time)))
  const days = Math.round((localDay(now) - localDay(newest)) / DAY)
  return seed
    .map(r => {
      let ms = Date.parse(r.date_time) + days * DAY
      if (ms > now) ms -= DAY
      return { ...r, date_time: new Date(ms).toISOString() }
    })
    .sort((a, b) => Date.parse(a.date_time) - Date.parse(b.date_time))
}

const matchKey = (amount, category, dateTime) =>
  `${Number(amount).toFixed(2)}|${category}|${Date.parse(dateTime)}`

// Posts every row, then sets reflections on the ones that have an answer.
// onProgress(done, total) is called after each row. Resolves to { added, failed }.
export async function loadDemoData(onProgress) {
  const rows = shiftedSeed()
  let added = 0
  let failed = 0

  for (const r of rows) {
    const payload = { amount: r.amount, category: r.category, mood: r.mood, note: r.note, date_time: r.date_time }
    try {
      const res = await api.logTransaction(payload)
      if (res === undefined) throw new Error('signed out')
      if (res?.detail) failed += 1
      else added += 1
    } catch (err) {
      if (err?.message === 'signed out') throw err
      failed += 1
    }
    onProgress?.(added + failed, rows.length)
  }

  // POST /transactions doesn't return the new id, so read the list back and
  // match on amount, category and time. A failure here only leaves answers out,
  // so it never throws: the spends are already in.
  try {
    const res = await api.getTransactions()
    const ids = new Map()
    for (const t of res?.transactions ?? []) {
      const key = matchKey(t.amount, t.category, t.date_time)
      ids.set(key, [...(ids.get(key) ?? []), t.id])
    }
    for (const r of rows) {
      if (!r.reflection) continue
      const id = ids.get(matchKey(r.amount, r.category, r.date_time))?.shift()
      if (id == null) continue
      await saveReflection(id, r.reflection).catch(() => {})
    }
  } catch {
    // Patterns is a little thinner without the answers; the spends still show.
  }

  return { added, failed }
}
