// A tiny stand-in for the browser bits the preferences touch: a cookie jar
// behind `document.cookie`, `<html>` with classList/style, localStorage,
// matchMedia, location and event listeners. No dependencies.

export interface FakeBrowserOptions {
  cookie?: string
  hostname?: string
  protocol?: "http:" | "https:"
  /** localStorage contents, or "throw" for blocked storage. */
  storage?: Record<string, string> | "throw"
  /** OS answer: true = light, false = dark, null = no answer, "throw". */
  prefersLight?: boolean | null | "throw"
  cookiesBlocked?: boolean
}

type Listener = () => void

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

export function createFakeBrowser(options: FakeBrowserOptions = {}) {
  const jar = new Map<string, string>()
  const sets: string[] = []
  for (const part of (options.cookie ?? "").split(";")) {
    const eq = part.indexOf("=")
    if (eq > 0) jar.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim())
  }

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
  }

  const document = new Target() as Target & { cookie: string; documentElement: typeof root; visibilityState: string }
  Object.defineProperty(document, "cookie", {
    get() {
      if (options.cookiesBlocked) throw new Error("SecurityError: cookies blocked")
      return [...jar].map(([k, v]) => `${k}=${v}`).join("; ")
    },
    set(raw: string) {
      if (options.cookiesBlocked) throw new Error("SecurityError: cookies blocked")
      sets.push(raw)
      const first = raw.split(";")[0]
      const eq = first.indexOf("=")
      const name = first.slice(0, eq).trim()
      const value = first.slice(eq + 1).trim()
      if (/max-age=0/i.test(raw)) jar.delete(name)
      else jar.set(name, value)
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

  const location = { hostname: options.hostname ?? "localhost", protocol: options.protocol ?? "http:" }
  const window = Object.assign(new Target(), { localStorage, matchMedia, location })

  return {
    document,
    window,
    location,
    localStorage,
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
    dispatch(target: Target, type: string) {
      for (const fn of [...(target.listeners.get(type) ?? [])]) fn()
    },
  }
}

export type FakeBrowser = ReturnType<typeof createFakeBrowser>

/** Puts a fake browser on globalThis for code that uses the globals. */
export function installFakeBrowser(options: FakeBrowserOptions = {}): FakeBrowser & { uninstall: () => void } {
  const b = createFakeBrowser(options)
  const g = globalThis as Record<string, unknown>
  const keys = ["document", "window", "location", "localStorage", "matchMedia"] as const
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
