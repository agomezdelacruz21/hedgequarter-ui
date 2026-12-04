// Session watcher (plan `logins-homogeneos.md`, fase 3f; contract point 7).
// Plain module: no React, no `next`. The client component lives in
// `session-watch-client.tsx`.
//
// When a person signs out anywhere, HQ Auth tells every product server to
// server (back-channel logout) and each product treats that person's older
// sessions as dead. A tab already open does not know until it asks. This
// watcher asks the product's own check route when the tab comes back
// (visibilitychange → visible, focus, pageshow) and every 60 s while the
// tab is visible. A 401 sends the tab to the product's entry with
// `?signed_out=1`; anything else (network error, timeout, 5xx, 429, a
// redirect) leaves the person where they are. It never starts a sign-in,
// never follows a redirect and never reads or writes a cookie.

/** How often a visible tab asks. */
export const SESSION_CHECK_INTERVAL_MS = 60_000

/** A check that has not answered by then counts as "no answer". */
export const SESSION_CHECK_TIMEOUT_MS = 10_000

/**
 * Two triggers this close together make one request (coming back to a tab
 * fires visibilitychange, focus and sometimes pageshow at once).
 */
export const SESSION_CHECK_MIN_GAP_MS = 2_000

/** What one check said. Only `signed_out` ever moves the tab. */
export type SessionCheckResult = "alive" | "signed_out" | "unknown"

type FetchLike = (input: string, init?: RequestInit) => Promise<{ status: number }>

/**
 * Asks `checkUrl` once. 2xx → `alive`; 401 → `signed_out`; anything else
 * (other status, opaque redirect, network error, timeout) → `unknown`.
 * Same-origin credentials, `no-store`, `redirect: "manual"` (a check route
 * that redirects to a sign-in page must not start one).
 */
export async function checkSession(
  checkUrl: string,
  options: { fetch?: FetchLike; timeoutMs?: number } = {}
): Promise<SessionCheckResult> {
  const doFetch: FetchLike | undefined = options.fetch ?? (typeof fetch === "function" ? (fetch as FetchLike) : undefined)
  if (!doFetch) return "unknown"
  const timeoutMs = options.timeoutMs ?? SESSION_CHECK_TIMEOUT_MS
  const controller = typeof AbortController === "function" ? new AbortController() : null
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const request = doFetch(checkUrl, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "manual",
      headers: { Accept: "application/json" },
      signal: controller?.signal,
    })
    const timeout = new Promise<"timeout">((resolve) => {
      timer = setTimeout(() => {
        controller?.abort()
        resolve("timeout")
      }, timeoutMs)
    })
    const res = await Promise.race([request, timeout])
    if (res === "timeout") return "unknown"
    if (res.status === 401) return "signed_out"
    if (res.status >= 200 && res.status < 300) return "alive"
    return "unknown"
  } catch {
    return "unknown"
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/**
 * `entryUrl` with `signed_out=1` (replacing any value it had), keeping the
 * rest of its query and fragment. A relative entry (`/login`, `/`) stays
 * relative; an absolute one stays absolute.
 */
export function signedOutEntryUrl(entryUrl: string): string {
  const base = "https://entry.invalid"
  let url: URL
  try {
    url = new URL(entryUrl || "/", base)
  } catch {
    url = new URL("/", base)
  }
  url.searchParams.set("signed_out", "1")
  if (url.origin === base) return `${url.pathname}${url.search}${url.hash}`
  return url.toString()
}

export interface SessionWatchOptions {
  /** The product's check route (same origin), e.g. `/api/auth/session`. */
  checkUrl: string
  /** The product's entry, e.g. `/` or `/login`; `signed_out=1` is added. */
  entryUrl: string
  /** Default `SESSION_CHECK_INTERVAL_MS` (60 s). */
  intervalMs?: number
  /** Default `SESSION_CHECK_TIMEOUT_MS` (10 s). */
  timeoutMs?: number
  /** Default `SESSION_CHECK_MIN_GAP_MS` (2 s). */
  minGapMs?: number
  /** For tests; default the global `fetch`. */
  fetch?: FetchLike
  /** Every result, for a product that wants to know (never required). */
  onResult?: (result: SessionCheckResult) => void
  /**
   * What to do on a 401, given the entry URL with `signed_out=1`. Default
   * `location.replace(target)` (no history entry: Back does not return to
   * the dead page).
   */
  onSignedOut?: (target: string) => void
}

/**
 * Starts watching; returns the function that stops it. Does nothing (and
 * returns a no-op) outside a browser. At most one request at a time; after
 * a 401 it stops itself and moves the tab once.
 */
export function startSessionWatch(options: SessionWatchOptions): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") return () => {}
  const intervalMs = positive(options.intervalMs, SESSION_CHECK_INTERVAL_MS)
  const minGapMs = Math.max(0, options.minGapMs ?? SESSION_CHECK_MIN_GAP_MS)
  let stopped = false
  let inflight = false
  let lastStarted = Number.NEGATIVE_INFINITY
  let timer: ReturnType<typeof setInterval> | undefined

  const visible = () => document.visibilityState !== "hidden"

  const run = async () => {
    if (stopped || inflight || !visible()) return
    const now = Date.now()
    if (now - lastStarted < minGapMs) return
    lastStarted = now
    inflight = true
    let result: SessionCheckResult = "unknown"
    try {
      result = await checkSession(options.checkUrl, { fetch: options.fetch, timeoutMs: options.timeoutMs })
    } finally {
      inflight = false
    }
    if (stopped) return
    try {
      options.onResult?.(result)
    } catch {
      // a product's callback never breaks the watcher
    }
    if (result !== "signed_out") return
    stop()
    const target = signedOutEntryUrl(options.entryUrl)
    if (options.onSignedOut) options.onSignedOut(target)
    else window.location.replace(target)
  }

  const startTimer = () => {
    if (timer === undefined && !stopped) timer = setInterval(() => void run(), intervalMs)
  }
  const stopTimer = () => {
    if (timer !== undefined) clearInterval(timer)
    timer = undefined
  }

  const onVisibility = () => {
    if (visible()) {
      startTimer()
      void run()
    } else {
      stopTimer()
    }
  }
  const onFocus = () => void run()
  const onPageShow = () => void run()

  document.addEventListener("visibilitychange", onVisibility)
  window.addEventListener("focus", onFocus)
  window.addEventListener("pageshow", onPageShow)
  if (visible()) startTimer()

  function stop() {
    if (stopped) return
    stopped = true
    stopTimer()
    document.removeEventListener("visibilitychange", onVisibility)
    window.removeEventListener("focus", onFocus)
    window.removeEventListener("pageshow", onPageShow)
  }
  return stop
}

function positive(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback
}

// ── The check route's answer, the same in every product ──────────────────

/** Body of the check route: `{"session":"active"}` or `{"session":"none"}`. */
export type SessionCheckBody = { session: "active" | "none" }

/** Headers of the check route's answer, alive or not. */
export const SESSION_CHECK_HEADERS: Readonly<Record<string, string>> = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
}

/** Status and body for a live session (200) or none / a dead one (401). */
export function sessionCheckPayload(alive: boolean): { status: 200 | 401; body: SessionCheckBody } {
  return alive ? { status: 200, body: { session: "active" } } : { status: 401, body: { session: "none" } }
}

/**
 * The check route's `Response` (Fetch API, as a Next route handler
 * returns it): 200 `{"session":"active"}` or 401 `{"session":"none"}`,
 * JSON, `Cache-Control: no-store`. The route only reads the session; it
 * never refreshes, extends or sets a cookie.
 */
export function sessionCheckResponse(alive: boolean): Response {
  const { status, body } = sessionCheckPayload(alive)
  return new Response(JSON.stringify(body), { status, headers: { ...SESSION_CHECK_HEADERS } })
}
