/**
 * A minimal client-side router. With only two pages a router library would be
 * overkill; this uses the History API directly.
 */
import { useSyncExternalStore } from 'react'

export type Route = { page: 'lobby' } | { page: 'room'; roomId: string }

export function parseRoute(pathname: string): Route {
  const match = pathname.match(/^\/room\/([\w-]+)\/?$/)
  return match ? { page: 'room', roomId: match[1] } : { page: 'lobby' }
}

export const roomPath = (roomId: string) => `/room/${roomId}`

export function navigate(path: string) {
  history.pushState(null, '', path)
  dispatchEvent(new PopStateEvent('popstate'))
}

function subscribe(onChange: () => void) {
  addEventListener('popstate', onChange)
  return () => removeEventListener('popstate', onChange)
}

/** Re-renders when the URL changes (navigate() or the browser back button). */
export function useRoute(): Route {
  const pathname = useSyncExternalStore(subscribe, () => location.pathname)
  return parseRoute(pathname)
}
