// Mood palette for characters and mood chips.
// Keys follow the app's existing mood names and order (see LogScreen / TransactionsScreen).
// "Angry" has no palette of its own, so it reuses the Stressed colours and motion.

export const MOODS = {
  Happy:       { c1: '#FFC4CF', c2: '#FFE0C7', motion: 'bob' },
  Stressed:    { c1: '#F09AA8', c2: '#D9A0C8', motion: 'shake' },
  Anxious:     { c1: '#C9B6EE', c2: '#B8C6F2', motion: 'jitter' },
  Bored:       { c1: '#D9C6EA', c2: '#C9C4E0', motion: 'slow' },
  Sad:         { c1: '#A9C2F0', c2: '#C9D6F5', motion: 'sink' },
  Excited:     { c1: '#FFE58A', c2: '#FFC2D6', motion: 'bounce' },
  Angry:       { c1: '#F09AA8', c2: '#D9A0C8', motion: 'shake' },
  Calm:        { c1: '#F4C6D9', c2: '#C8C8F0', motion: 'slow' },
  Tired:       { c1: '#DCCFE0', c2: '#C3CCE2', motion: 'sink' },
  Celebratory: { c1: '#FFB0DA', c2: '#FFE6A3', motion: 'bounce' },
}

export const MOOD_NAMES = Object.keys(MOODS)
