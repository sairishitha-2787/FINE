// DEV ONLY: character cast sheet at /dev/cast. Remove this file and its route before the demo.
import { useEffect, useState } from 'react'
import Character from '../../components/Character'

const KINDS = ['star', 'piggy', 'sprout', 'moon', 'cat']
const CAST_MOODS = ['Calm', 'Happy', 'Celebratory', 'Excited', 'Stressed', 'Anxious', 'Tired', 'Bored', 'Sad']

export default function CastScreen() {
  const [size, setSize] = useState(96)
  const [leaves, setLeaves] = useState(2)
  const [cycle, setCycle] = useState(false)
  const [shift, setShift] = useState(0)

  useEffect(() => {
    if (!cycle) return
    const t = setInterval(() => setShift(s => s + 1), 1800)
    return () => clearInterval(t)
  }, [cycle])

  return (
    <div className="p-6 text-ink">
      <h1 className="text-xl font-bold mb-4">Cast: 5 kinds × 9 moods</h1>

      <div className="flex flex-wrap items-center gap-6 mb-6 text-base">
        <label className="flex items-center gap-2">
          Size {size}px
          <input type="range" min="30" max="160" value={size} onChange={e => setSize(Number(e.target.value))} />
        </label>
        <label className="flex items-center gap-2">
          Sprout leaves {leaves}
          <input type="range" min="0" max="6" value={leaves} onChange={e => setLeaves(Number(e.target.value))} />
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={cycle} onChange={e => setCycle(e.target.checked)} />
          Cycle moods (tests colour + face transitions)
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="border-separate" style={{ borderSpacing: 16 }}>
          <thead>
            <tr>
              <th />
              {CAST_MOODS.map(m => <th key={m} className="text-xs text-muted font-semibold">{m}</th>)}
            </tr>
          </thead>
          <tbody>
            {KINDS.map(kind => (
              <tr key={kind}>
                <th className="text-sm text-muted font-semibold text-right pr-2">{kind}</th>
                {CAST_MOODS.map((m, i) => {
                  const mood = CAST_MOODS[(i + shift) % CAST_MOODS.length]
                  return (
                    <td key={m} style={{ paddingBottom: size * 0.15 }}>
                      <Character kind={kind} mood={mood} size={size} leaves={leaves} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
