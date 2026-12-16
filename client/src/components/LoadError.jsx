import EmptyState from './EmptyState'
import useOnline from '../hooks/useOnline'

// Shown when a screen's data couldn't load, so an outage never looks like an empty account.
// `message` is the API client's errorMessage() text. "Try again" reloads the page unless
// the screen passes its own onRetry.
// While offline, AppShell already shows the offline Cat and refreshes on reconnect,
// so this stays out of the way instead of showing a second card.
export default function LoadError({ message, onRetry, className = '' }) {
  const online = useOnline()
  if (!online) return null

  const retry = onRetry ?? (() => window.location.reload())
  return (
    <EmptyState
      role="alert"
      mood="Sad"
      title="Couldn't load this"
      body={message || 'Something went wrong.'}
      action={{ label: 'Try again', onClick: retry }}
      className={className}
    />
  )
}
