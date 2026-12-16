// Regret rates per mood x category, from answered check-ins (tracker F11).
// Used by the regret card on Patterns and the pattern card on Home.

const MIN_ANSWERED = 2

// How a category reads inside a sentence: "your Stressed shopping".
const CATEGORY_PHRASE = {
  'Food & Dining': 'dining',
  'Personal Care': 'personal care',
  'Bills & Utilities': 'bills',
  'EMI & Loans': 'EMIs',
}
export const categoryPhrase = c => CATEGORY_PHRASE[c] ?? c.toLowerCase()

// transactions: rows with `reflection` already merged from the local fallback
// (see withReflections in reflections.js).
export function regretStats(transactions) {
  const pairs = new Map()
  for (const t of transactions) {
    if (!t.reflection) continue
    const key = `${t.mood}|${t.category}`
    const p = pairs.get(key) ?? { mood: t.mood, category: t.category, answered: 0, regret: 0, worth: 0, total: 0 }
    p.answered += 1
    p.total += Number(t.amount) || 0
    if (t.reflection === 'regret') p.regret += 1
    if (t.reflection === 'worth_it') p.worth += 1
    pairs.set(key, p)
  }

  const rows = [...pairs.values()]
    .filter(p => p.answered >= MIN_ANSWERED)
    .map(p => ({ ...p, rate: p.regret / p.answered, worthRate: p.worth / p.answered }))

  // Ranked by how many times, then by rate: 6 regrets out of 8 is a stronger
  // pattern than 2 out of 2, so it should lead.
  const regretTriggers = rows
    .filter(p => p.rate >= 0.5)
    .sort((a, b) => b.regret - a.regret || b.rate - a.rate || b.total - a.total)
    .slice(0, 4)

  const happyTreats = rows
    .filter(p => p.worthRate >= 0.6)
    .sort((a, b) => b.worth - a.worth || b.worthRate - a.worthRate || b.total - a.total)
    .slice(0, 3)

  return { regretTriggers, happyTreats, hasAnswers: rows.length > 0 }
}

export const percent = r => `${Math.round(r * 100)}%`

export function regretSentence(p) {
  return `You regret ${percent(p.rate)} of your ${p.mood} ${categoryPhrase(p.category)} (${p.regret} of ${p.answered})`
}

export function treatSentence(p) {
  return `${p.mood} ${categoryPhrase(p.category)}: worth it ${p.worth} of ${p.answered}`
}

// One line for the Home pattern card, or null when there's nothing to say yet.
export function insightSentence(stats) {
  const top = stats.regretTriggers[0]
  if (!top) return null
  return `You regret ${percent(top.rate)} of your ${top.mood} ${categoryPhrase(top.category)}: ${top.regret} of ${top.answered} times.`
}
