import { useEffect, useRef } from 'react'

/** Ref for a native <dialog> that opens as a modal when it is mounted. */
export function useModal() {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    // The guard matters in StrictMode, which runs effects twice in development.
    if (!ref.current?.open) ref.current?.showModal()
  }, [])
  return ref
}
