/**
 * Shared theme and language preferences for every hedgequarter product
 * (plan `logins-homogeneos.md` § 3, «Preferencias comunes»).
 *
 * One cookie for the theme and one for the language, readable by every
 * subdomain of hedgequarter.com, so a choice made in one product shows up in
 * all of them. HQ Auth (Jinja) and the landing follow the same contract
 * without importing this file; see the README.
 *
 * Contract (do not change without changing the plan):
 *   hq_theme  "light" | "dark". Absent or anything else: "light" when the OS
 *             asks for light (`prefers-color-scheme: light`), otherwise "dark".
 *   hq_lang   one of the supported codes ("es" | "en" by default). Absent or
 *             anything else: the first supported language of Accept-Language
 *             / navigator.languages; if none, "en".
 *   Attributes: Path=/; Max-Age=31536000; SameSite=Lax; Secure on https; no
 *             HttpOnly. Domain=.hedgequarter.com when the host is
 *             hedgequarter.com or one of its subdomains; on any other host
 *             (localhost, previews) no Domain.
 *   The theme is applied as the `dark` class on <html> plus a matching
 *   `color-scheme`, before the first paint (see `preferences-script.ts`).
 *
 * Everything here is plain TypeScript with no React and no "use client":
 * the pure functions work the same on the server (pass the request's
 * `Cookie` / `Accept-Language` headers) and in the browser. The functions
 * that touch `document` say so and never throw.
 */

export type HqTheme = "light" | "dark"

export interface HqLanguage {
  /** Lower-case code stored in the cookie, e.g. "es". */
  code: string
  /** Name shown in the selector, written in its own language. */
  label: string
}

export const HQ_THEME_COOKIE = "hq_theme"
export const HQ_LANG_COOKIE = "hq_lang"
/** One year, in seconds. */
export const HQ_PREFERENCE_MAX_AGE = 31536000
export const HQ_COOKIE_DOMAIN = ".hedgequarter.com"
export const HQ_THEMES: readonly HqTheme[] = ["light", "dark"]
/** Theme when there is no cookie and the OS says nothing. */
export const HQ_DEFAULT_THEME: HqTheme = "dark"
/** Language when there is no cookie and the browser matches nothing. */
export const HQ_DEFAULT_LANG = "en"

/** Supported languages, in selector order. Add one here and every product
 *  that uses the defaults offers it (it still needs its translations). */
export const HQ_LANGUAGES: readonly HqLanguage[] = [
  { code: "es", label: "Español" },
  { code: "en", label: "English" },
]

export const HQ_LANGUAGE_CODES: readonly string[] = HQ_LANGUAGES.map((l) => l.code)

/** Accepts a list of codes or of `HqLanguage`. */
export type SupportedLanguages = readonly string[] | readonly HqLanguage[]

function codesOf(supported: SupportedLanguages | undefined): readonly string[] {
  if (!supported) return HQ_LANGUAGE_CODES
  return (supported as readonly (string | HqLanguage)[]).map((l) => (typeof l === "string" ? l : l.code))
}

// ── Reading ─────────────────────────────────────────────────────────────

/**
 * Value of the first cookie called `name` in a `Cookie` header or in
 * `document.cookie`; null when absent. Percent-decoded when possible.
 */
export function readCookie(cookies: string | null | undefined, name: string): string | null {
  if (typeof cookies !== "string" || !cookies) return null
  for (const part of cookies.split(";")) {
    const eq = part.indexOf("=")
    if (eq === -1) continue
    if (part.slice(0, eq).trim() !== name) continue
    let value = part.slice(eq + 1).trim()
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1)
    try {
      value = decodeURIComponent(value)
    } catch {
      // keep the raw value; validation will reject it if it is odd
    }
    return value
  }
  return null
}

/** "light" | "dark", or null for anything else (exact, case-sensitive). */
export function parseTheme(value: unknown): HqTheme | null {
  return value === "light" || value === "dark" ? value : null
}

/** One of the supported codes, or null for anything else (exact). */
export function parseLang(value: unknown, supported?: SupportedLanguages): string | null {
  if (typeof value !== "string") return null
  return codesOf(supported).includes(value) ? value : null
}

/** The valid `hq_theme` in a cookie string, or null. */
export function readThemeCookie(cookies: string | null | undefined): HqTheme | null {
  return parseTheme(readCookie(cookies, HQ_THEME_COOKIE))
}

/** The valid `hq_lang` in a cookie string, or null. */
export function readLangCookie(cookies: string | null | undefined, supported?: SupportedLanguages): string | null {
  return parseLang(readCookie(cookies, HQ_LANG_COOKIE), supported)
}

// ── Resolving ───────────────────────────────────────────────────────────

/**
 * Effective theme: valid cookie → OS (`prefersLight` true = light) → dark.
 * `prefersLight` null/undefined means the OS said nothing (or, on the
 * server, that it is unknown).
 */
export function resolveTheme(input: { cookie?: unknown; prefersLight?: boolean | null }): HqTheme {
  const fromCookie = parseTheme(input.cookie)
  if (fromCookie) return fromCookie
  return input.prefersLight === true ? "light" : HQ_DEFAULT_THEME
}

/**
 * Language ranges of an Accept-Language header, best first (by q, then by
 * position), lower-cased, without q=0 and without "*".
 */
export function parseAcceptLanguage(header: string | null | undefined): string[] {
  if (typeof header !== "string" || !header.trim()) return []
  const ranges: { tag: string; q: number; i: number }[] = []
  header.split(",").forEach((raw, i) => {
    const [tagPart, ...params] = raw.split(";")
    const tag = tagPart.trim().toLowerCase()
    if (!tag || tag === "*") return
    let q = 1
    for (const p of params) {
      const m = /^\s*q\s*=\s*(.*?)\s*$/i.exec(p)
      if (m) q = /^[0-9.]+$/.test(m[1]) ? Number(m[1]) : NaN // unreadable q: drop the range
    }
    if (!Number.isFinite(q) || q <= 0) return
    ranges.push({ tag, q: Math.min(q, 1), i })
  })
  ranges.sort((a, b) => b.q - a.q || a.i - b.i)
  return ranges.map((r) => r.tag)
}

/**
 * First supported language among the browser's, matching by primary
 * subtag ("es-AR" → "es"). `accepted` is an Accept-Language header or
 * `navigator.languages`. Null when none matches.
 */
export function matchLanguage(
  accepted: string | readonly string[] | null | undefined,
  supported?: SupportedLanguages
): string | null {
  const codes = codesOf(supported)
  const tags = typeof accepted === "string" ? parseAcceptLanguage(accepted) : (accepted ?? []).map((t) => String(t).trim().toLowerCase())
  for (const tag of tags) {
    if (!tag) continue
    if (codes.includes(tag)) return tag
    const primary = tag.split("-")[0]
    if (codes.includes(primary)) return primary
  }
  return null
}

/** Effective language: valid cookie → browser languages → "en". */
export function resolveLanguage(input: {
  cookie?: unknown
  accepted?: string | readonly string[] | null
  supported?: SupportedLanguages
}): string {
  return (
    parseLang(input.cookie, input.supported) ??
    matchLanguage(input.accepted, input.supported) ??
    (codesOf(input.supported).includes(HQ_DEFAULT_LANG) ? HQ_DEFAULT_LANG : codesOf(input.supported)[0] ?? HQ_DEFAULT_LANG)
  )
}

/**
 * Preferences as the server can know them, from the request headers.
 * `theme` is null when there is no valid cookie: only the browser knows
 * the OS setting, so the boot script decides (render `<html>` without the
 * `dark` class and with `suppressHydrationWarning`).
 */
export function getServerPreferences(input: {
  cookie?: string | null
  acceptLanguage?: string | null
  supported?: SupportedLanguages
}): { theme: HqTheme | null; lang: string; langFromCookie: boolean } {
  const cookieLang = readLangCookie(input.cookie, input.supported)
  return {
    theme: readThemeCookie(input.cookie),
    lang: resolveLanguage({ cookie: cookieLang, accepted: input.acceptLanguage, supported: input.supported }),
    langFromCookie: cookieLang !== null,
  }
}

// ── Writing ─────────────────────────────────────────────────────────────

/**
 * `Domain` for the preference cookies on this host: ".hedgequarter.com" for
 * hedgequarter.com and its subdomains, otherwise undefined (host-only).
 * Accepts a hostname or a Host header (a port is ignored).
 */
export function cookieDomainFor(host: string | null | undefined): string | undefined {
  if (typeof host !== "string") return undefined
  let h = host.trim().toLowerCase()
  if (h.startsWith("[")) return undefined // IPv6 literal
  h = h.replace(/:\d+$/, "").replace(/\.$/, "")
  if (h === "hedgequarter.com" || h.endsWith(".hedgequarter.com")) return HQ_COOKIE_DOMAIN
  return undefined
}

/**
 * Full `Set-Cookie` / `document.cookie` string for a preference cookie,
 * with the contract's attributes. Usable on the server too.
 */
export function serializePreferenceCookie(
  name: string,
  value: string,
  options: { host?: string | null; secure?: boolean } = {}
): string {
  let out = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${HQ_PREFERENCE_MAX_AGE}; SameSite=Lax`
  const domain = cookieDomainFor(options.host)
  if (domain) out += `; Domain=${domain}`
  if (options.secure) out += "; Secure"
  return out
}

function browserCookieOptions(): { host: string; secure: boolean } | null {
  if (typeof document === "undefined" || typeof location === "undefined") return null
  return { host: location.hostname, secure: location.protocol === "https:" }
}

function writeCookie(name: string, value: string): boolean {
  const opts = browserCookieOptions()
  if (!opts) return false
  try {
    document.cookie = serializePreferenceCookie(name, value, opts)
    return readCookie(document.cookie, name) === value
  } catch {
    return false
  }
}

/** Browser only. Stores the theme for all hedgequarter; true if it stuck. */
export function writeThemeCookie(theme: HqTheme): boolean {
  if (!parseTheme(theme)) return false
  return writeCookie(HQ_THEME_COOKIE, theme)
}

/** Browser only. Stores the language for all hedgequarter; true if it stuck. */
export function writeLangCookie(lang: string, supported?: SupportedLanguages): boolean {
  if (!parseLang(lang, supported)) return false
  return writeCookie(HQ_LANG_COOKIE, lang)
}

// ── Browser helpers ─────────────────────────────────────────────────────

/** Browser only: the OS asks for light (true), dark (false) or nothing (null). */
export function systemPrefersLight(): boolean | null {
  try {
    if (typeof matchMedia !== "function") return null
    if (matchMedia("(prefers-color-scheme: light)").matches) return true
    if (matchMedia("(prefers-color-scheme: dark)").matches) return false
  } catch {
    // ignore
  }
  return null
}

function documentCookie(): string | null {
  try {
    return typeof document === "undefined" ? null : document.cookie
  } catch {
    return null
  }
}

/** Browser only: the effective theme right now (cookie → OS → dark). */
export function getBrowserTheme(): HqTheme {
  return resolveTheme({ cookie: readCookie(documentCookie(), HQ_THEME_COOKIE), prefersLight: systemPrefersLight() })
}

/** Browser only: the effective language right now (cookie → navigator → en). */
export function getBrowserLanguage(supported?: SupportedLanguages): string {
  let accepted: readonly string[] = []
  try {
    if (typeof navigator !== "undefined") accepted = navigator.languages?.length ? navigator.languages : [navigator.language]
  } catch {
    // ignore
  }
  return resolveLanguage({ cookie: readCookie(documentCookie(), HQ_LANG_COOKIE), accepted, supported })
}

/** Browser only: puts the theme on <html> (`dark` class + `color-scheme`). */
export function applyTheme(theme: HqTheme, root?: HTMLElement): void {
  try {
    const el = root ?? (typeof document === "undefined" ? null : document.documentElement)
    if (!el) return
    el.classList.toggle("dark", theme === "dark")
    el.style.colorScheme = theme
  } catch {
    // ignore
  }
}

/** Browser only: stores and applies a theme picked by the person. */
export function setTheme(theme: HqTheme): void {
  if (!parseTheme(theme)) return
  writeThemeCookie(theme)
  applyTheme(theme)
}

/** Browser only: the theme currently painted on <html>. */
export function getAppliedTheme(root?: HTMLElement): HqTheme | null {
  try {
    const el = root ?? (typeof document === "undefined" ? null : document.documentElement)
    if (!el) return null
    return el.classList.contains("dark") ? "dark" : "light"
  } catch {
    return null
  }
}

/**
 * Browser only. When the tab comes back (`visibilitychange` → visible, or
 * `focus`) re-reads the cookies: re-applies the theme (a change made in
 * another product shows without reloading) and, when `hq_lang` holds a
 * valid language different from `getLang()`, calls `onLangChange` — the
 * product decides whether to reload or just switch. Returns a cleanup.
 */
export function startPreferencesSync(options: {
  getLang?: () => string | null | undefined
  onLangChange?: (lang: string) => void
  supported?: SupportedLanguages
}): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") return () => {}
  const check = () => {
    applyTheme(getBrowserTheme())
    if (!options.onLangChange) return
    const lang = readLangCookie(documentCookie(), options.supported)
    if (lang && lang !== options.getLang?.()) options.onLangChange(lang)
  }
  const onVisible = () => {
    if (document.visibilityState === "visible") check()
  }
  try {
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("focus", check)
  } catch {
    return () => {}
  }
  return () => {
    document.removeEventListener("visibilitychange", onVisible)
    window.removeEventListener("focus", check)
  }
}
