// Session watcher (fase 3f): when it asks, what moves the tab and what
// never does, no overlapping requests, no cookies, and the check route's
// answer. Runs on the fake browser with Node's mock timers.
import { test, mock, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createElement as h } from "react"
import { renderToString } from "react-dom/server"

import {
  checkSession,
  sessionCheckPayload,
  sessionCheckResponse,
  signedOutEntryUrl,
  startSessionWatch,
  SESSION_CHECK_INTERVAL_MS,
  type SessionCheckResult,
} from "../src/session-watch.ts"
import { SessionWatch } from "../src/session-watch-client.tsx"
import { installFakeBrowser, type FakeBrowser } from "./support/fake-browser.ts"

const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

type Call = { url: string; init?: RequestInit }

/** A fetch whose answers the test controls; `pending` holds open requests. */
function fakeFetch(answer: (n: number) => number | "throw" | "hang" = () => 200) {
  const calls: Call[] = []
  const pending: ((status: number) => void)[] = []
  const fn = (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    const a = answer(calls.length)
    if (a === "throw") return Promise.reject(new TypeError("Failed to fetch"))
    if (a === "hang") return new Promise<{ status: number }>((resolve) => pending.push((status) => resolve({ status })))
    return Promise.resolve({ status: a })
  }
  return { fn, calls, pending }
}

let b: FakeBrowser & { uninstall: () => void }
let replaced: string[]

beforeEach(() => {
  b = installFakeBrowser({ hostname: "ledger.hedgequarter.com", protocol: "https:" })
  replaced = []
  ;(b.location as unknown as { replace: (u: string) => void }).replace = (u: string) => void replaced.push(u)
  mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: 1_000_000 })
})

afterEach(() => {
  mock.timers.reset()
  b.uninstall()
})

function watch(f: ReturnType<typeof fakeFetch>, extra: Partial<Parameters<typeof startSessionWatch>[0]> = {}) {
  const results: SessionCheckResult[] = []
  const stop = startSessionWatch({
    checkUrl: "/api/auth/session",
    entryUrl: "/",
    fetch: f.fn,
    onResult: (r) => void results.push(r),
    ...extra,
  })
  return { stop, results }
}

test("asks every 60 s while visible, not before", async () => {
  const f = fakeFetch()
  watch(f)
  assert.equal(f.calls.length, 0, "no request on start (the page was just rendered with a session)")
  mock.timers.tick(SESSION_CHECK_INTERVAL_MS - 1)
  await flush()
  assert.equal(f.calls.length, 0)
  mock.timers.tick(1)
  await flush()
  assert.equal(f.calls.length, 1)
  mock.timers.tick(SESSION_CHECK_INTERVAL_MS)
  await flush()
  assert.equal(f.calls.length, 2)
  assert.equal(f.calls[0].url, "/api/auth/session")
  const init = f.calls[0].init!
  assert.equal(init.method, "GET")
  assert.equal(init.credentials, "same-origin")
  assert.equal(init.cache, "no-store")
  assert.equal(init.redirect, "manual", "never follows a redirect to a sign-in page")
})

test("hidden tab: no timer requests; coming back asks at once and restarts the timer", async () => {
  const f = fakeFetch()
  watch(f)
  b.visibilityState = "hidden"
  b.dispatch(b.document, "visibilitychange")
  mock.timers.tick(SESSION_CHECK_INTERVAL_MS * 5)
  await flush()
  assert.equal(f.calls.length, 0)
  b.visibilityState = "visible"
  b.dispatch(b.document, "visibilitychange")
  await flush()
  assert.equal(f.calls.length, 1)
  mock.timers.tick(SESSION_CHECK_INTERVAL_MS)
  await flush()
  assert.equal(f.calls.length, 2)
})

test("focus and pageshow ask; visibilitychange + focus together make one request", async () => {
  const f = fakeFetch()
  watch(f)
  b.dispatch(b.window, "focus")
  await flush()
  assert.equal(f.calls.length, 1)
  mock.timers.tick(5_000)
  b.dispatch(b.window, "pageshow", { type: "pageshow", persisted: true })
  await flush()
  assert.equal(f.calls.length, 2)
  mock.timers.tick(5_000)
  b.dispatch(b.document, "visibilitychange")
  b.dispatch(b.window, "focus")
  b.dispatch(b.window, "pageshow")
  await flush()
  assert.equal(f.calls.length, 3)
})

test("focus on a hidden page does not ask", async () => {
  const f = fakeFetch()
  watch(f)
  b.visibilityState = "hidden"
  b.dispatch(b.window, "focus")
  await flush()
  assert.equal(f.calls.length, 0)
})

test("no overlapping requests: a slow check blocks the next trigger until it answers", async () => {
  const f = fakeFetch(() => "hang")
  watch(f, { timeoutMs: 120_000 })
  b.dispatch(b.window, "focus")
  await flush()
  mock.timers.tick(SESSION_CHECK_INTERVAL_MS)
  b.dispatch(b.window, "focus")
  await flush()
  assert.equal(f.calls.length, 1)
  f.pending[0](200)
  await flush()
  await flush()
  mock.timers.tick(SESSION_CHECK_INTERVAL_MS)
  await flush()
  assert.equal(f.calls.length, 2)
})

test("401 → location.replace(entry?signed_out=1), once, and the watcher stops", async () => {
  const f = fakeFetch(() => 401)
  const { results } = watch(f, { entryUrl: "/login?next=%2Freports" })
  b.dispatch(b.window, "focus")
  await flush()
  await flush()
  assert.deepEqual(results, ["signed_out"])
  assert.deepEqual(replaced, ["/login?next=%2Freports&signed_out=1"])
  mock.timers.tick(SESSION_CHECK_INTERVAL_MS * 3)
  b.dispatch(b.window, "focus")
  await flush()
  assert.equal(f.calls.length, 1)
  assert.equal(replaced.length, 1)
})

test("network errors, 5xx, 429, 403 and redirects never move the tab", async () => {
  const answers: (number | "throw")[] = ["throw", 500, 502, 503, 429, 403, 0, 302]
  const f = fakeFetch((n) => answers[n - 1] ?? 200)
  const { results } = watch(f)
  for (let i = 0; i < answers.length; i++) {
    mock.timers.tick(SESSION_CHECK_INTERVAL_MS)
    await flush()
    await flush()
  }
  assert.equal(f.calls.length, answers.length)
  assert.deepEqual(results, answers.map(() => "unknown"))
  assert.deepEqual(replaced, [])
})

test("a check that never answers times out as unknown and frees the next one", async () => {
  const f = fakeFetch((n) => (n === 1 ? "hang" : 200))
  const { results } = watch(f)
  b.dispatch(b.window, "focus")
  await flush()
  mock.timers.tick(10_000)
  await flush()
  await flush()
  assert.deepEqual(results, ["unknown"])
  assert.equal(f.calls[0].init!.signal?.aborted, true)
  mock.timers.tick(SESSION_CHECK_INTERVAL_MS)
  await flush()
  await flush()
  assert.deepEqual(results, ["unknown", "alive"])
  assert.deepEqual(replaced, [])
})

test("never sets or reads a cookie, never starts a sign-in", async () => {
  const f = fakeFetch((n) => (n < 3 ? 200 : 401))
  watch(f)
  for (let i = 0; i < 3; i++) {
    mock.timers.tick(SESSION_CHECK_INTERVAL_MS)
    await flush()
    await flush()
  }
  assert.deepEqual(b.sets, [])
  assert.ok(f.calls.every((c) => c.url === "/api/auth/session"))
  assert.deepEqual(replaced, ["/?signed_out=1"])
  const src = readFileSync(new URL("../src/session-watch.ts", import.meta.url), "utf8")
  assert.doesNotMatch(src, /document\.cookie/)
  assert.doesNotMatch(src, /authorize|\/auth\/launch|location\.(?:href|assign)/)
})

test("stop() removes the listeners and the timer", async () => {
  const f = fakeFetch()
  const { stop } = watch(f)
  stop()
  b.dispatch(b.window, "focus")
  b.dispatch(b.document, "visibilitychange")
  mock.timers.tick(SESSION_CHECK_INTERVAL_MS * 2)
  await flush()
  assert.equal(f.calls.length, 0)
  assert.equal(b.window.listeners.get("focus")?.size ?? 0, 0)
  assert.equal(b.document.listeners.get("visibilitychange")?.size ?? 0, 0)
})

test("stopped while a check is in flight: its 401 does nothing", async () => {
  const f = fakeFetch(() => "hang")
  const { stop, results } = watch(f)
  b.dispatch(b.window, "focus")
  await flush()
  stop()
  f.pending[0](401)
  await flush()
  await flush()
  assert.deepEqual(results, [])
  assert.deepEqual(replaced, [])
})

test("onSignedOut replaces the default redirect", async () => {
  const f = fakeFetch(() => 401)
  const seen: string[] = []
  watch(f, { entryUrl: "https://grid.hedgequarter.com/?signed_out=0#x", onSignedOut: (t) => void seen.push(t) })
  b.dispatch(b.window, "focus")
  await flush()
  await flush()
  assert.deepEqual(seen, ["https://grid.hedgequarter.com/?signed_out=1#x"])
  assert.deepEqual(replaced, [])
})

test("signedOutEntryUrl keeps relative entries relative", () => {
  assert.equal(signedOutEntryUrl("/"), "/?signed_out=1")
  assert.equal(signedOutEntryUrl(""), "/?signed_out=1")
  assert.equal(signedOutEntryUrl("/login"), "/login?signed_out=1")
  assert.equal(signedOutEntryUrl("/?signed_out=1&signed_out=2"), "/?signed_out=1")
  assert.equal(signedOutEntryUrl("https://trace.hedgequarter.com/login"), "https://trace.hedgequarter.com/login?signed_out=1")
})

test("checkSession maps statuses", async () => {
  const at = (status: number) => checkSession("/x", { fetch: () => Promise.resolve({ status }) })
  assert.equal(await at(200), "alive")
  assert.equal(await at(204), "alive")
  assert.equal(await at(401), "signed_out")
  assert.equal(await at(403), "unknown")
  assert.equal(await at(500), "unknown")
  assert.equal(await checkSession("/x", { fetch: () => Promise.reject(new Error("x")) }), "unknown")
})

test("outside a browser: no-op", () => {
  b.uninstall()
  const stop = startSessionWatch({ checkUrl: "/x", entryUrl: "/", fetch: () => Promise.resolve({ status: 401 }) })
  stop()
  b = installFakeBrowser()
})

test("check route answer: 200 active / 401 none, JSON, no-store", async () => {
  assert.deepEqual(sessionCheckPayload(true), { status: 200, body: { session: "active" } })
  assert.deepEqual(sessionCheckPayload(false), { status: 401, body: { session: "none" } })
  const ok = sessionCheckResponse(true)
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get("cache-control"), "no-store")
  assert.equal(ok.headers.get("content-type"), "application/json")
  assert.deepEqual(await ok.json(), { session: "active" })
  const no = sessionCheckResponse(false)
  assert.equal(no.status, 401)
  assert.deepEqual(await no.json(), { session: "none" })
  assert.equal(no.headers.get("set-cookie"), null)
})

test("SessionWatch renders nothing on the server", () => {
  assert.equal(renderToString(h(SessionWatch, { checkUrl: "/x", entryUrl: "/" })), "")
})
