/** Why the server refused what I did, for a moment. See docs/architecture.md, §55. */
import { useEffect } from 'react'
import { CloseButton } from './CloseButton'

const SHOWN_FOR = 4000

/** `onClose` must always be the same function: a new one would start the time again. */
export function ErrorNotice({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, SHOWN_FOR)
    return () => clearTimeout(timer)
  }, [message, onClose])
  return (
    <div className="banner error" role="alert">
      {message}
      <CloseButton onClick={onClose} />
    </div>
  )
}
