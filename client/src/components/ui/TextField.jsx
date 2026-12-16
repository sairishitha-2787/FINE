import { useId } from 'react'

// Labelled input: visible label above, white 52px field, error in regret red underneath.
export default function TextField({ label, error, hint, className = '', ...inputProps }) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <label htmlFor={id} className="text-base font-semibold text-ink">{label}</label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`w-full h-[52px] px-4 bg-surface border rounded-field text-md text-ink placeholder:text-subtle outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
          error ? 'border-regret' : 'border-border focus:border-primary'
        }`}
        {...inputProps}
      />
      {error && <p id={errorId} aria-live="polite" className="text-sm font-semibold text-regret">{error}</p>}
      {!error && hint && <p className="text-sm text-muted">{hint}</p>}
    </div>
  )
}
