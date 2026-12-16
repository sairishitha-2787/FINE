import Character from './Character'
import { Button, Card } from './ui'

// The Cat explains an empty, error or offline screen and offers one next step.
// action: { label, onClick } (optional)
export default function EmptyState({ mood = 'Calm', title, body, action, role, className = '' }) {
  return (
    <Card role={role} className={`flex flex-col items-center text-center gap-3 max-w-[480px] w-full mx-auto py-8 ${className}`}>
      <Character kind="cat" mood={mood} size={96} />
      <h2 className="text-[18px] font-bold text-ink leading-snug mt-2">{title}</h2>
      {body && <p className="text-base text-muted max-w-[42ch]">{body}</p>}
      {action && (
        <Button variant="outline" className="mt-2" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </Card>
  )
}

// Shared copy for "no transactions yet" (Home and Patterns).
export function NoTransactions({ onLog }) {
  return (
    <EmptyState
      mood="Calm"
      title="Nothing here yet"
      body="Log your first spend and I'll start spotting patterns."
      action={{ label: 'Log a spend', onClick: onLog }}
    />
  )
}

export function Offline() {
  return (
    <EmptyState
      role="status"
      mood="Tired"
      title="You're offline"
      body="Your last numbers are shown. We'll refresh when you're back."
    />
  )
}
