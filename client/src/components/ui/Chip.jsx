import { useRef } from 'react'
import { focusRing } from './focus'

export function Chip({ selected = false, className = '', children, ...rest }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={`inline-flex items-center gap-2 h-10 px-[14px] rounded-pill border text-base font-medium cursor-pointer transition-colors ${
        selected ? 'bg-primary border-primary text-white' : 'bg-surface border-border text-ink'
      } ${focusRing} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}

// Single-select chip group (e.g. mood picker). Arrow keys move and select, as a radiogroup should.
export default function ChipGroup({ label, options, value, onChange, renderOption, className = '', ...rest }) {
  const refs = useRef([])
  const current = options.indexOf(value)

  function handleKeyDown(e, i) {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
    if (!(e.key in keys)) return
    e.preventDefault()
    const next = (i + keys[e.key] + options.length) % options.length
    onChange(options[next])
    refs.current[next]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={label} className={`flex flex-wrap gap-2 ${className}`} {...rest}>
      {options.map((opt, i) => (
        <Chip
          key={opt}
          ref={el => { refs.current[i] = el }}
          selected={opt === value}
          tabIndex={opt === value || (current === -1 && i === 0) ? 0 : -1}
          onClick={() => onChange(opt)}
          onKeyDown={e => handleKeyDown(e, i)}
        >
          {renderOption ? renderOption(opt) : opt}
        </Chip>
      ))}
    </div>
  )
}
