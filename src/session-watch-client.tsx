"use client"

// The session watcher as a client component (fase 3f). The logic lives in
// `session-watch.ts`; this only starts it after hydration and stops it on
// unmount or when a prop changes.

import * as React from "react"

import { startSessionWatch, type SessionCheckResult } from "./session-watch"

export interface SessionWatchProps {
  /** The product's check route (same origin), e.g. `/api/auth/session`. */
  checkUrl: string
  /** The product's entry, e.g. `/` or `/login`; `signed_out=1` is added. */
  entryUrl: string
  /** Default 60 s. */
  intervalMs?: number
  /** True while there is no signed-in user on this page (nothing to watch). */
  disabled?: boolean
  /** Every check's result (optional). */
  onResult?: (result: SessionCheckResult) => void
}

/** Starts the watcher for this component's lifetime. */
export function useSessionWatch({ checkUrl, entryUrl, intervalMs, disabled, onResult }: SessionWatchProps): void {
  const onResultRef = React.useRef(onResult)
  React.useEffect(() => {
    onResultRef.current = onResult
  }, [onResult])
  React.useEffect(() => {
    if (disabled) return undefined
    return startSessionWatch({ checkUrl, entryUrl, intervalMs, onResult: (r) => onResultRef.current?.(r) })
  }, [checkUrl, entryUrl, intervalMs, disabled])
}

/** Renders nothing; mount it once in the signed-in layout. */
export function SessionWatch(props: SessionWatchProps): null {
  useSessionWatch(props)
  return null
}
