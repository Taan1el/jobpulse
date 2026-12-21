import { useEffect, useRef, useState } from 'react'

/** The ref for the summary, and a function a form calls on a failed submit to move focus to it. */
export function useErrorSummary() {
  const summaryRef = useRef<HTMLElement>(null)
  const pending = useRef(false)
  const [, setAttempt] = useState(0)

  // Runs after every render, so the summary exists by the time focus is requested.
  useEffect(() => {
    if (pending.current && summaryRef.current) {
      pending.current = false
      summaryRef.current.focus()
    }
  })

  function focusSummary() {
    pending.current = true
    // A second failed submit changes no state of its own, so ask for a render.
    setAttempt((count) => count + 1)
  }

  return { summaryRef, focusSummary }
}
