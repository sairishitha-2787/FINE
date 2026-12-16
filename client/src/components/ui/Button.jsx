import { focusRing } from './focus'

const VARIANTS = {
  primary:
    'w-full h-14 rounded-field bg-primary text-white font-semibold text-md',
  outline:
    'h-11 px-5 rounded-pill border border-border bg-surface text-ink font-semibold text-base',
  'ghost-dashed':
    'h-11 px-5 rounded-field border border-dashed border-border-dashed bg-transparent text-muted font-semibold text-base',
}

export default function Button({ variant = 'primary', type = 'button', className = '', children, ...rest }) {
  return (
    <button
      type={type}
      className={`ui-btn inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${focusRing} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
