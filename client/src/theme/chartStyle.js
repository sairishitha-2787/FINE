import { MOODS } from './moods'

// Shared recharts styling: plum for totals, mood c1 for mood series,
// no grid except a light baseline, 12px muted axis labels.

export const PLUM = '#3B2559'
export const BASELINE = '#EFEAF6'

export const moodColor = mood => (MOODS[mood] ?? MOODS.Calm).c1

const tick = { fill: '#6B6478', fontFamily: 'Manrope, system-ui, sans-serif', fontSize: 12 }

export const X_AXIS = { tick, tickLine: false, axisLine: { stroke: BASELINE } }
export const Y_AXIS = { tick, tickLine: false, axisLine: false, width: 56 }
