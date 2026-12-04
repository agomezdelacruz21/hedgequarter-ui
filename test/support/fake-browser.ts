// A tiny stand-in for the browser bits the preferences touch: a cookie jar
// behind `document.cookie` (one copy per name + domain, like a browser, so
// a host-only copy and a `Domain=` copy can coexist; `document.cookie`
// lists them oldest first), `<html>` with classList/style/lang,
// localStorage, sessionStorage, matchMedia, location and event listeners.
// No dependencies.

export interface FakeBrowserOptions {
  /** Host-only cookies, "a=1; b=2". */
  cookie?: string
  /** Cookies with their domain ("" = host-only), oldest first. */
  copies?: { name: string; value: string; domain?: string }[]
  hostname?: string
  protocol?: "http:" | "https:"
  /** localStorage contents (mutated in place), or "throw" for blocked storage. */
  storage?: Record<string, string> | "throw"
  /** sessionStorage contents (mutated in place). */
  session?: Record<string, string>
  /** OS answer: true = light, false = dark, null = no answer, "throw". */
  prefersLight?: boolean | null | "throw"
  cookiesBlocked?: boolean
}

type Listener = (event?: unknown) => void

class Target {
  listeners = new Map<string, Set<Listener>>()
  addEventListener(type: string, fn: Listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(fn)
  }
  removeEventListener(type: string, fn: Listener) {
    this.listeners.get(type)?.delete(fn)
  }
}

/** Cookie jar keyed by name + domain; Map order = creation order. */
class Jar {
  entries = new Map<string, { name: string; domain: string; value: string }>()
  private key(name: string, domain: string) {
    return `${name}\u0000${domain}`
  }
  /** Value of the last copy (what a reader that keeps the last one sees). */
  get(name: string): string | undefined {
    let v: string | undefined
    for (const e of this.entries.values()) if (e.name === name) v = e.value
    return v
  }
  set(name: string, value: string, domain = "") {
    this.entries.set(this.key(name, domain), { name, domain, value })
  }
  delete(name: string, domain = "") {
    this.entries.delete(this.key(name, domain))
  }
  copies(name: string) {
    return [...this.entries.values()].filter((e) => e.name === name).map(({ domain, value }) => ({ domain, value }))
  }
  toString() {
    return [...this.entries.values()].map((e) => `${e.name}=${e.value}`).join("; ")
  }
}

export function createFakeBrowser(options: FakeBrowserOptions = {}) {
  const jar = new Jar()
  const sets: string[] = []
  for (const part of (options.cookie ?? "").split(";")) {
    const eq = part.indexOf("=")
    if (eq > 0) jar.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim())
  }
  for (const c of options.copies ?? []) jar.set(c.name, c.value, c.domain ?? "")

  const classes = new Set<string>()
  const root = {
    classList: {
      add: (c: string) => void classes.add(c),
      remove: (c: string) => void classes.delete(c),
      contains: (c: string) => classes.has(c),
      toggle: (c: string, force?: boolean) => {
        const on = force ?? !classes.has(c)
        if (on) classes.add(c)
        else classes.delete(c)
        return on
      },
    },
    style: {} as Record<string, string>,
    lang: "",
  }

  const document = new Target() as Target & { cookie: string; documentElement: typeof root; visibilityState: string }
  Object.defineProperty(document, "cookie", {
    get() {
      if (options.cookiesBlocked) throw new Error("SecurityError: cookies blocked")
      return jar.toString()
    },
    set(raw: string) {
      if (options.cookiesBlocked) throw new Error("SecurityError: cookies blocked")
      sets.push(raw)
      const first = raw.split(";")[0]
      const eq = first.indexOf("=")
      const name = first.slice(0, eq).trim()
      const value = first.slice(eq + 1).trim()
      const dm = /;\s*domain=([^;]+)/i.exec(raw)
      const domain = dm ? "." + dm[1].trim().toLowerCase().replace(/^\./, "") : ""
      if (/max-age=0/i.test(raw)) jar.delete(name, domain)
      else jar.set(name, value, domain)
    },
  })
  document.documentElement = root
  document.visibilityState = "visible"

  const media: { query: string; target: Target }[] = []
  let prefersLight = options.prefersLight ?? null
  const matchMedia = (query: string) => {
    if (prefersLight === "throw") throw new Error("no matchMedia")
    const target = new Target()
    media.push({ query, target })
    return {
      get matches() {
        if (query.includes("light")) return prefersLight === true
        if (query.includes("dark")) return prefersLight === false
        return false
      },
      addEventListener: (t: string, fn: Listener) => target.addEventListener(t, fn),
      removeEventListener: (t: string, fn: Listener) => target.removeEventListener(t, fn),
    }
  }

  const store = options.storage ?? {}
  const localStorage = {
    getItem(key: string) {
      if (store === "throw") throw new Error("SecurityError: storage blocked")
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null
    },
    setItem(key: string, value: string) {
      if (store === "throw") throw new Error("SecurityError: storage blocked")
      store[key] = String(value)
    },
  }

  const session = options.session ?? {}
  const sessionStorage = {
    getItem: (key: string) => (Object.prototype.hasOwnProperty.call(session, key) ? session[key] : null),
    setItem: (key: string, value: string) => void (session[key] = String(value)),
    removeItem: (key: string) => void delete session[key],
  }

  const location = {
    hostname: options.hostname ?? "localhost",
    protocol: options.protocol ?? "http:",
    reloads: 0,
    reload() {
      location.reloads++
    },
  }
  const window = Object.assign(new Target(), { localStorage, sessionStorage, matchMedia, location }) as Target & Record<string, unknown>

  return {
    document,
    window,
    location,
    localStorage,
    sessionStorage,
    session,
    matchMedia,
    root,
    jar,
    sets,
    get visibilityState() {
      return document.visibilityState
    },
    set visibilityState(v: string) {
      document.visibilityState = v
    },
    setPrefersLight(v: boolean | null) {
      prefersLight = v
      for (const m of media) for (const fn of m.target.listeners.get("change") ?? []) fn()
    },
    dispatch(target: Target, type: string, event?: unknown) {
      for (const fn of [...(target.listeners.get(type) ?? [])]) fn(event ?? { type })
    },
  }
}

export type FakeBrowser = ReturnType<typeof createFakeBrowser>

/** Puts a fake browser on globalThis for code that uses the globals. */
export function installFakeBrowser(options: FakeBrowserOptions = {}): FakeBrowser & { uninstall: () => void } {
  const b = createFakeBrowser(options)
  const g = globalThis as Record<string, unknown>
  const keys = ["document", "window", "location", "localStorage", "sessionStorage", "matchMedia"] as const
  const saved = keys.map((k) => [k, Object.getOwnPropertyDescriptor(g, k)] as const)
  for (const k of keys) Object.defineProperty(g, k, { value: b[k], configurable: true, writable: true })
  return Object.assign(b, {
    uninstall() {
      for (const [k, d] of saved) {
        if (d) Object.defineProperty(g, k, d)
        else delete g[k]
      }
    },
  })
}
