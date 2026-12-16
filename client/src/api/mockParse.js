// Sample receipt drafts used until the real parser (I1) is deployed.
// Each has some nulls, which the Log screen highlights as fields to fill.
const SAMPLE_DRAFTS = [
  { amount: 486, category: 'Food & Dining', note: 'Swiggy order', date_time: null },
  { amount: 1249, category: null, note: 'Myntra kurta', date_time: '2026-12-14T19:42:00' },
  { amount: null, category: 'Groceries', note: 'BigBasket', date_time: '2026-12-15T10:05:00' },
]

let next = 0

// Resolves after ~700 ms with the next sample, in rotation.
export function mockParseDraft() {
  const draft = { ...SAMPLE_DRAFTS[next] }
  next = (next + 1) % SAMPLE_DRAFTS.length
  return new Promise(resolve => setTimeout(() => resolve(draft), 700))
}
