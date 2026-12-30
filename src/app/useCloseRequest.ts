import { useEffect, useEffectEvent } from 'react'

/**
 * Closes a menu when the player asks to "go back": Escape, or Android's back button (which
 * would otherwise leave the room). Call it from a component that exists only while it is open.
 *
 * CloseWatcher is the browser's own API for this, and what <dialog> does by itself. If several
 * things are open, only the last one closes. Browsers without it get just Escape.
 */
export function useCloseRequest(onClose: () => void) {
  const close = useEffectEvent(onClose)

  useEffect(() => {
    if ('CloseWatcher' in window) {
      const watcher = new CloseWatcher()
      watcher.onclose = () => close()
      // Closed another way (✕, a click outside): a forgotten watcher would swallow the next "back".
      return () => watcher.destroy()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])
}
