import { useId, useMemo, useState } from 'react'
import { MOODS } from '../theme/moods'
import './Character.css'

const INK = '#2a1830'
const PINK_MOUTH = '#e2708f'

// ─── Body shapes ──────────────────────────────────────────────────────────────

function starPoints() {
  const pts = []
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * 2 * Math.PI - Math.PI / 2
    const lobe = Math.pow((1 + Math.cos(5 * (t + Math.PI / 2))) / 2, 1.1)
    const r = 46 * (0.66 + 0.34 * lobe)
    pts.push(`${(50 + r * Math.cos(t)).toFixed(2)},${(53 + r * Math.sin(t) * 0.96).toFixed(2)}`)
  }
  return pts.join(' ')
}

// Sprout leaf slots, top first, alternating right / left down the stem.
const LEAF_RIGHT = 'M55 18 C62 8 74 12 72 18 C68 24 60 24 55 18 Z'
const LEAF_LEFT = 'M51 24 C44 15 34 18 36 23 C39 28 46 28 51 24 Z'
const LEAF_SLOTS = [
  { d: LEAF_RIGHT, fill: '#b6e3c0', origin: [55, 18], dx: 0, dy: 0, s: 1 },
  { d: LEAF_LEFT, fill: '#c9ecd0', origin: [51, 24], dx: 0, dy: 0, s: 1 },
  { d: LEAF_RIGHT, fill: '#c9ecd0', origin: [55, 18], dx: -3.5, dy: 9, s: 0.8 },
  { d: LEAF_LEFT, fill: '#b6e3c0', origin: [51, 24], dx: -0.8, dy: 6, s: 0.8 },
  { d: LEAF_RIGHT, fill: '#b6e3c0', origin: [55, 18], dx: -5, dy: 14, s: 0.62 },
  { d: LEAF_LEFT, fill: '#c9ecd0', origin: [51, 24], dx: -1, dy: 10, s: 0.62 },
]

function leafTransform({ origin: [ox, oy], dx, dy, s }) {
  // scale about the leaf's stem attachment point, then slide down the stem
  return `translate(${dx} ${dy}) translate(${ox} ${oy}) scale(${s}) translate(${-ox} ${-oy})`
}

const FACE_OFFSET = {
  star: [0, 0],
  piggy: [0, -4],
  sprout: [0, 2],
  moon: [4, 0],
  cat: [0, 0],
}

function Body({ kind, fill, leaves, star }) {
  switch (kind) {
    case 'star':
      return <polygon points={star} fill={fill} />
    case 'piggy':
      return (
        <>
          <path d="M27 40 Q22 20 39 28 Z M73 40 Q78 20 61 28 Z" fill={fill} />
          <ellipse cx="50" cy="56" rx="37" ry="31" fill={fill} />
        </>
      )
    case 'sprout': {
      const n = Math.max(0, Math.min(6, Math.floor(leaves)))
      return (
        <>
          <path d="M50 34 C50 26 52 20 56 16" stroke="#8fcf9f" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          {LEAF_SLOTS.slice(0, n).map((leaf, i) => (
            <path key={i} d={leaf.d} fill={leaf.fill} transform={leafTransform(leaf)} />
          ))}
          <ellipse cx="50" cy="58" rx="33" ry="28" fill={fill} />
        </>
      )
    }
    case 'moon':
      return (
        <>
          <circle cx="50" cy="55" r="35" fill={fill} />
          <path d="M50 20 A35 35 0 0 0 50 90 A26 35 0 0 1 50 20 Z" fill="#3b2559" opacity=".12" />
          <circle cx="62" cy="38" r="3.2" fill="#fff" opacity=".3" />
          <circle cx="70" cy="70" r="2.3" fill="#fff" opacity=".3" />
        </>
      )
    case 'cat':
    default:
      return (
        <>
          <path d="M22 44 L25 20 L42 30 Z M78 44 L75 20 L58 30 Z" fill={fill} />
          <ellipse cx="50" cy="56" rx="36" ry="30" fill={fill} />
        </>
      )
  }
}

// Crisp (unblurred) details that belong to the body, not the face.
function BodyDetails({ kind }) {
  if (kind !== 'piggy') return null
  return (
    <g>
      <ellipse cx="50" cy="60" rx="6.5" ry="4.4" fill="#ff8fae" opacity=".55" />
      <circle cx="48" cy="60" r="1" fill="#b2557a" />
      <circle cx="52" cy="60" r="1" fill="#b2557a" />
    </g>
  )
}

// ─── Faces ────────────────────────────────────────────────────────────────────

// Spiral built from half-arcs of growing radius, centred on (cx, cy).
function swirl(cx, cy) {
  return `M${cx} ${cy} a.5 .5 0 0 1 1 0 a1 1 0 0 1 -2 0 a1.5 1.5 0 0 1 3 0 a2 2 0 0 1 -4 0`
}

const happyEyes = <path d="M39 48.5 l5 3 l-5 3 M61 48.5 l-5 3 l5 3" />

const FACES = {
  Calm: {
    eyes: <path d="M38.5 51.5 q3 3 6 0 M55.5 51.5 q3 3 6 0" />,
    mouth: <path d="M48.5 57.5 q1.5 1.6 3 0" />,
  },
  Happy: {
    eyes: happyEyes,
    mouth: <path d="M47.5 56.5 q2.5 3 5 0" />,
  },
  Celebratory: {
    eyes: happyEyes,
    mouth: <path d="M46.5 56 h7 q-3.5 6 -7 0z" fill={PINK_MOUTH} />,
    extra: (
      <g fill="#fff" stroke="none">
        <circle cx="67" cy="40" r="1.5" />
        <circle cx="71.5" cy="45" r="1" />
      </g>
    ),
  },
  Excited: {
    blink: true,
    eyes: (
      <g fill={INK} stroke="none">
        <circle cx="42" cy="51" r="2.2" />
        <circle cx="58" cy="51" r="2.2" />
      </g>
    ),
    mouth: <ellipse cx="50" cy="58.5" rx="1.9" ry="2.5" fill={PINK_MOUTH} />,
  },
  Stressed: {
    eyes: <path d={`${swirl(41.5, 51)} ${swirl(57.5, 51)}`} strokeWidth="1.2" />,
    mouth: <path d="M44 59 l2 -1.4 l2 1.4 l2 -1.4 l2 1.4 l2 -1.4 l2 1.4" />,
  },
  Anxious: {
    blink: true,
    eyes: (
      <g>
        <circle cx="42" cy="51" r="2.6" fill="#fff" />
        <circle cx="58" cy="51" r="2.6" fill="#fff" />
        <circle cx="42" cy="51.4" r="1.2" fill={INK} stroke="none" />
        <circle cx="58" cy="51.4" r="1.2" fill={INK} stroke="none" />
      </g>
    ),
    mouth: <path d="M48 58.5 h4" />,
  },
  Tired: {
    eyes: <path d="M39 50.5 l6 1.6 M61 50.5 l-6 1.6" />,
    mouth: <path d="M48 58.5 h4" />,
  },
  Bored: {
    blink: true,
    eyes: (
      <g>
        <circle cx="42" cy="51" r="1.9" />
        <circle cx="58" cy="51" r="1.9" />
      </g>
    ),
    mouth: <path d="M47 58.5 h6" />,
  },
  Sad: {
    blink: true,
    eyes: (
      <g fill={INK} stroke="none">
        <circle cx="42" cy="51" r="1.5" />
        <circle cx="58" cy="51" r="1.5" />
      </g>
    ),
    mouth: <path d="M47.5 59 q2.5 -2 5 0" />,
    extra: <path d="M58.5 54 v4.5" stroke="#8fb3ff" />,
  },
}
// The app also has "Angry", which shares the Stressed palette and face.
FACES.Angry = FACES.Stressed

function Face({ mood, className, onAnimationEnd }) {
  const face = FACES[mood] ?? FACES.Calm
  return (
    <g className={className} onAnimationEnd={onAnimationEnd}>
      <g className={face.blink ? 'char-eyes char-eyes--blink' : 'char-eyes'}>{face.eyes}</g>
      {face.mouth}
      {face.extra}
    </g>
  )
}

// ─── Character ────────────────────────────────────────────────────────────────

export default function Character({ kind = 'star', mood = 'Calm', size = 96, leaves = 2, label }) {
  const rawId = useId()
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '')
  const gradId = `char-grad-${uid}`
  const blurId = `char-blur-${uid}`

  const star = useMemo(() => starPoints(), [])

  const palette = MOODS[mood] ?? MOODS.Calm
  const motion = palette.motion

  // Cross-fade: keep the previous face on screen while it fades out.
  // (State adjusted during render, as React recommends, instead of in an effect.)
  const [shownMood, setShownMood] = useState(mood)
  const [prevMood, setPrevMood] = useState(null)
  if (mood !== shownMood) {
    setPrevMood(shownMood)
    setShownMood(mood)
  }

  const [fx, fy] = FACE_OFFSET[kind] ?? [0, 0]

  return (
    <div
      className="character"
      role="img"
      aria-label={label ?? `${kind}, feeling ${mood}`}
      style={{
        width: size,
        height: size,
        '--char-c1': palette.c1,
        '--char-c2': palette.c2,
      }}
    >
      <div className={`char-shadow char-shadow--${motion}`} aria-hidden="true" />

      <div className={`char-body char-motion--${motion}`}>
        <svg
          viewBox="0 0 100 100"
          width={size}
          height={size}
          style={{ overflow: 'visible', display: 'block' }}
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.15" style={{ stopColor: 'var(--char-c1)' }} />
              <stop offset="0.9" style={{ stopColor: 'var(--char-c2)' }} />
            </linearGradient>
            <filter id={blurId} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.4" />
            </filter>
          </defs>

          <g filter={`url(#${blurId})`}>
            <Body kind={kind} fill={`url(#${gradId})`} leaves={leaves} star={star} />
          </g>

          <BodyDetails kind={kind} />

          <g
            transform={`translate(${fx} ${fy})`}
            stroke={INK}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            {prevMood && prevMood !== shownMood && (
              <Face
                key={`out-${prevMood}`}
                mood={prevMood}
                className="char-face char-face--out"
                onAnimationEnd={e => { if (e.target === e.currentTarget) setPrevMood(null) }}
              />
            )}
            <Face key={`in-${shownMood}`} mood={shownMood} className="char-face char-face--in" />
          </g>
        </svg>
      </div>
    </div>
  )
}
