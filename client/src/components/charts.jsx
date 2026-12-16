import { moodColor } from '../theme/chartStyle'

const rupees = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN')

// Small white card tooltip. With `moods`, the label gets its mood colour swatch.
export function ChartTooltip({ active, payload, label, moods = false }) {
  if (!active || !payload?.length) return null
  const name = label ?? payload[0].name
  return (
    <div className="bg-surface rounded-field shadow-card px-3 py-2">
      {name != null && (
        <p className="text-xs text-muted flex items-center gap-1.5">
          {moods && <MoodSwatch mood={name} />}
          {name}
        </p>
      )}
      <p className="text-base font-semibold text-ink">{rupees(payload[0].value)}</p>
    </div>
  )
}

// Colour dot for a mood. Always placed next to the mood's name, never on its own.
export function MoodSwatch({ mood, size = 10 }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block rounded-pill shrink-0"
      style={{ width: size, height: size, background: moodColor(mood), boxShadow: 'inset 0 0 0 1px rgba(59,37,89,0.12)' }}
    />
  )
}
