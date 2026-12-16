import { useSyncExternalStore } from 'react'

function subscribe(cb) {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

// False while the browser reports no network (navigator.onLine); updates live.
export default function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true)
}
