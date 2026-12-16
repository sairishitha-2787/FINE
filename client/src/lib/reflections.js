import { api } from '../api/client'

// Spends worth asking "was it worth it?" about. Same list as the server's
// DISCRETIONARY_CATEGORIES, minus Other, which the plan says isn't discretionary.
export const DISCRETIONARY = [
  'Food & Dining', 'Shopping', 'Entertainment', 'Personal Care', 'Gifts', 'Groceries',
]

// Button label <-> stored value (the server's ALLOWED_REFLECTIONS).
export const REFLECTION_VALUE = { 'Worth it': 'worth_it', Neutral: 'neutral', Regret: 'regret' }
export const REFLECTION_LABEL = { worth_it: 'Worth it', neutral: 'Neutral', regret: 'Regret' }

// Demo fallback: if the reflection endpoint isn't deployed (404), answers are kept
// here as {[transactionId]: 'worth_it' | 'neutral' | 'regret'} so the card still works.
const STORAGE_KEY = 'fine_reflections'

export function readLocalReflections() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeLocalReflection(id, reflection) {
  const all = readLocalReflections()
  all[id] = reflection
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
}

// The answer for a transaction: the server's value first, then the local fallback.
export function reflectionOf(tx, local = readLocalReflections()) {
  return tx.reflection ?? (tx.id != null ? local[tx.id] : undefined) ?? null
}

// Transactions with their reflection filled in from the local fallback, for
// screens that count answers (Patterns, weekly report).
export function withReflections(transactions) {
  const local = readLocalReflections()
  return transactions.map(t => ({ ...t, reflection: reflectionOf(t, local) }))
}

// Saves an answer. Resolves to 'server' or 'local'; rejects on any other failure
// so the UI can offer a retry.
export async function saveReflection(id, reflection) {
  try {
    await api.setReflection(id, reflection)
    return 'server'
  } catch (err) {
    if (err?.status === 404 || err?.status === 405) {
      writeLocalReflection(id, reflection)
      return 'local'
    }
    throw err
  }
}

const DAY = 24 * 60 * 60 * 1000

// Spends for the Home check-in: discretionary, at least a day old, unanswered,
// newest first. Rows without an id can't be saved, so they're skipped.
export function pendingCheckIns(transactions, now, local = readLocalReflections()) {
  return transactions
    .filter(t =>
      t.id != null &&
      DISCRETIONARY.includes(t.category) &&
      new Date(t.date_time).getTime() <= now - DAY &&
      !reflectionOf(t, local)
    )
    .sort((a, b) => new Date(b.date_time) - new Date(a.date_time))
}
