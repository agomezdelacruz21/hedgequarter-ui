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
 *             (localhost, previews, a host ending in a dot) no Domain.
 *   Values are checked exactly as they come (no %-decoding, no unquoting,
 *   case-sensitive). If a name appears twice, the LAST copy wins (what Next
 *   and Starlette read); whoever writes on a hedgequarter host first expires
 *   the host-only copy of the same name.
 *   The browser writes only when the person chooses (or in the one-off move
 *   of an old preference); servers that render pages renew the valid cookie
 *   they read (`preferenceRenewalHeaders`): Safari caps cookies written from
 *   JavaScript at 7 days.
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
/** localStorage mark left after the one-off move of an old preference. */
export const HQ_MIGRATED_KEY = "hq-prefs-migrated"

/** Supported languages, in selector order. Add one here and every product
 *  that uses the defaults offers it (it still needs its translations). */
export const HQ_LANGUAGES: readonly HqLanguage[] = [
  { code: "es", label: "Español" },
  { code: "en", label: "English" },
]

export const HQ_LANGUAGE_CODES: readonly string[] = HQ_LANGUAGES.map((l) => l.code)

/** Accepts a list of codes or of `HqLanguage` (null entries are ignored). */
export type SupportedLanguages = readonly (string | HqLanguage | null | undefined)[]

/** The codes of a supported-languages list; default es, en. */
export function languageCodes(supported?: SupportedLanguages | null): readonly string[] {
  if (!supported) return HQ_LANGUAGE_CODES
  return supported
    .map((l) => (typeof l === "string" ? l : l && typeof l.code === "string" ? l.code : null))
    .filter((c): c is string => typeof c === "string" && c.length > 0)
}

// ── Labels of the shared selector ───────────────────────────────────────

export interface PreferencesLabels {
  theme: string
  light: string
  dark: string
  language: string
}

/** Accessible labels of the selector, by the language being shown. */
export const PREFERENCES_LABELS: Record<"es" | "en", PreferencesLabels> = {
  es: { theme: "Tema", light: "Tema claro", dark: "Tema oscuro", language: "Idioma" },
  en: { theme: "Theme", light: "Light theme", dark: "Dark theme", language: "Language" },
}

// ── Reading ─────────────────────────────────────────────────────────────

/**
 * Value of the LAST cookie called `name` in a `Cookie` header or in
 * `document.cookie` (what Next and Starlette read); null when absent. The
 * value is returned as is: no %-decoding, no unquoting.
 */
export function readCookie(cookies: string | null | undefined, name: string): string | null {
  if (typeof cookies !== "string" || !cookies) return null
  let found: string | null = null
  for (const part of cookies.split(";")) {
    const eq = part.indexOf("=")
    if (eq === -1) continue
    if (part.slice(0, eq).trim() !== name) continue
    found = part.slice(eq + 1).trim()
  }
  return found
}

/** How many cookies called `name` the string holds. */
export function countCookie(cookies: string | null | undefined, name: string): number {
  if (typeof cookies !== "string" || !cookies) return 0
  return cookies.split(";").filter((part) => {
    const eq = part.indexOf("=")
    return eq !== -1 && part.slice(0, eq).trim() === name
  }).length
}

/** "light" | "dark", or null for anything else (exact, case-sensitive). */
export function parseTheme(value: unknown): HqTheme | null {
  return value === "light" || value === "dark" ? value : null
}

/** One of the supported codes, or null for anything else (exact). */
export function parseLang(value: unknown, supported?: SupportedLanguages): string | null {
  if (typeof value !== "string") return null
  return languageCodes(supported).includes(value) ? value : null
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
 * position), lower-cased, without q=0, an unreadable q, or "*".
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
  const codes = languageCodes(supported)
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
  const codes = languageCodes(input.supported)
  return (
    parseLang(input.cookie, input.supported) ??
    matchLanguage(input.accepted, input.supported) ??
    (codes.includes(HQ_DEFAULT_LANG) ? HQ_DEFAULT_LANG : codes[0] ?? HQ_DEFAULT_LANG)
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

/** Anything with `get(name)` for headers: `Headers`, Next's `headers()`. */
export interface HeadersLike {
  get(name: string): string | null | undefined
}

/**
 * Same as `getServerPreferences`, straight from the request headers
 * (`(await headers())` in a Next layout, `request.headers` in a proxy).
 * Reads the RAW `Cookie` header: Next's `cookies().toString()` decodes
 * `%xx` (`hq_lang=%65s` would come out as `es`), and the contract takes
 * the value as it is.
 */
export function getServerPreferencesFromHeaders(
  headers: HeadersLike,
  options: { supported?: SupportedLanguages } = {}
): { theme: HqTheme | null; lang: string; langFromCookie: boolean } {
  return getServerPreferences({
    cookie: headerValue(headers, "cookie"),
    acceptLanguage: headerValue(headers, "accept-language"),
    supported: options.supported,
  })
}

function headerValue(headers: HeadersLike | null | undefined, name: string): string | null {
  try {
    const v = headers?.get(name)
    return typeof v === "string" ? v : null
  } catch {
    return null
  }
}

// ── Writing ─────────────────────────────────────────────────────────────

/**
 * `Domain` for the preference cookies on this host: ".hedgequarter.com" for
 * hedgequarter.com and its subdomains, otherwise undefined (host-only).
 * Accepts a hostname or a Host header (a port is ignored). A host ending in
 * a dot, an IPv6 literal or anything outside [a-z0-9.-] gets no Domain.
 */
export function cookieDomainFor(host: string | null | undefined): string | undefined {
  if (typeof host !== "string") return undefined
  const h = host.trim().toLowerCase().replace(/:\d+$/, "")
  if (!/^[a-z0-9.-]+$/.test(h) || h.endsWith(".")) return undefined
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
  let out = `${name}=${value}; Path=/; Max-Age=${HQ_PREFERENCE_MAX_AGE}; SameSite=Lax`
  const domain = cookieDomainFor(options.host)
  if (domain) out += `; Domain=${domain}`
  if (options.secure) out += "; Secure"
  return out
}

/** `Set-Cookie` string that expires the host-only copy of `name`. */
export function expireHostOnlyCookie(name: string, options: { secure?: boolean } = {}): string {
  return `${name}=; Path=/; Max-Age=0; SameSite=Lax${options.secure ? "; Secure" : ""}`
}

/**
 * For the server of each product (its proxy / middleware), on document
 * navigations only: the `Set-Cookie` headers that renew the VALID
 * `hq_theme` / `hq_lang` the request carries — same value, contract
 * attributes, Domain rule — so a cookie written from JavaScript (7 days in
 * Safari) lives a year again. Nothing for absent or invalid cookies. On a
 * hedgequarter host where a name comes twice, the host-only copy is
 * expired first.
 */
export function preferenceRenewalHeaders(input: {
  cookie?: string | null
  host?: string | null
  secure?: boolean
  supported?: SupportedLanguages
}): string[] {
  const out: string[] = []
  const shared = cookieDomainFor(input.host) !== undefined
  const renew = (name: string, value: string | null) => {
    if (value === null) return
    if (shared && countCookie(input.cookie, name) > 1) out.push(expireHostOnlyCookie(name, { secure: input.secure }))
    out.push(serializePreferenceCookie(name, value, { host: input.host, secure: input.secure }))
  }
  renew(HQ_THEME_COOKIE, readThemeCookie(input.cookie))
  renew(HQ_LANG_COOKIE, readLangCookie(input.cookie, input.supported))
  return out
}

/** What the server helpers need from a request (`Request`, `NextRequest`). */
export interface RequestLike {
  method: string
  url: string | URL
  headers: HeadersLike
}

function requestUrl(request: RequestLike): URL | null {
  try {
    return new URL(String(request.url))
  } catch {
    return null
  }
}

function firstValue(v: string | null): string | null {
  if (v === null) return null
  const first = v.split(",")[0].trim()
  return first === "" ? null : first
}

/**
 * True for a request that loads a page: GET, outside `/api` and `/_next`,
 * no prefetch headers (`Purpose` / `Sec-Purpose`), and `Sec-Fetch-Dest:
 * document` — or, without that header, an `Accept` that includes
 * `text/html`. Fetches, images, scripts, RSC and API calls are not.
 */
export function isDocumentNavigation(request: RequestLike): boolean {
  if (String(request.method ?? "").toUpperCase() !== "GET") return false
  const url = requestUrl(request)
  if (!url) return false
  const path = url.pathname
  if (path === "/api" || path.startsWith("/api/") || path === "/_next" || path.startsWith("/_next/")) return false
  const h = request.headers
  for (const name of ["purpose", "sec-purpose", "x-purpose", "x-moz"]) {
    if (/prefetch|prerender/i.test(headerValue(h, name) ?? "")) return false
  }
  // Next removes these before the middleware runs; checked anyway for other servers.
  if (headerValue(h, "next-router-prefetch") !== null || headerValue(h, "rsc") !== null) return false
  const dest = headerValue(h, "sec-fetch-dest")
  if (dest !== null) return dest.trim().toLowerCase() === "document"
  return /text\/html/i.test(headerValue(h, "accept") ?? "")
}

/**
 * For each product's proxy / middleware: on a document navigation, the
 * `Set-Cookie` headers that renew the valid `hq_theme` / `hq_lang`
 * (`preferenceRenewalHeaders`); otherwise an empty list. The host is the
 * public one — `X-Forwarded-Host` (first value), else `Host`, and only
 * without both the URL's (behind `next start` the URL says `localhost`) —
 * and https comes from `X-Forwarded-Proto` (first value), else the URL.
 * The Domain rule is the usual exact one: a forged Host only changes the
 * answer sent to whoever forged it.
 */
export function renewPreferenceCookies(
  request: RequestLike,
  options: { supported?: SupportedLanguages } = {}
): string[] {
  if (!isDocumentNavigation(request)) return []
  const url = requestUrl(request)
  const h = request.headers
  const host = firstValue(headerValue(h, "x-forwarded-host")) ?? firstValue(headerValue(h, "host")) ?? url?.host ?? null
  const proto = firstValue(headerValue(h, "x-forwarded-proto"))
  const secure = proto !== null ? proto.toLowerCase() === "https" : url?.protocol === "https:"
  return preferenceRenewalHeaders({ cookie: headerValue(h, "cookie"), host, secure, supported: options.supported })
}

function browserCookieOptions(): { host: string; secure: boolean } | null {
  if (typeof document === "undefined" || typeof location === "undefined") return null
  return { host: location.hostname, secure: location.protocol === "https:" }
}

function writeCookie(name: string, value: string): boolean {
  const opts = browserCookieOptions()
  if (!opts) return false
  try {
    if (cookieDomainFor(opts.host)) document.cookie = expireHostOnlyCookie(name, { secure: opts.secure })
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

/** Name of the page-lifetime memory of the last theme chosen; the boot
 *  script reads it too (cookies blocked: the choice holds until reload). */
const CHOICE_GLOBAL = "__hqThemeChoice"

function rememberedChoice(): HqTheme | null {
  try {
    return typeof window === "undefined" ? null : parseTheme((window as unknown as Record<string, unknown>)[CHOICE_GLOBAL])
  } catch {
    return null
  }
}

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

/**
 * Browser only: the effective theme right now — cookie → the theme chosen
 * on this page if the cookie could not be stored → OS → dark.
 */
export function getBrowserTheme(): HqTheme {
  const cookie = readThemeCookie(documentCookie())
  return cookie ?? rememberedChoice() ?? resolveTheme({ prefersLight: systemPrefersLight() })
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

function rootElement(root?: HTMLElement): HTMLElement | null {
  return root ?? (typeof document === "undefined" ? null : document.documentElement)
}

/** Browser only: puts the theme on <html> (`dark` class + `color-scheme`). */
export function applyTheme(theme: HqTheme, root?: HTMLElement): void {
  try {
    const el = rootElement(root)
    if (!el) return
    el.classList.toggle("dark", theme === "dark")
    el.style.colorScheme = theme
  } catch {
    // ignore
  }
}

/** Browser only: sets `<html lang>`, for products that translate on the
 *  client (the server-rendered ones set it in their layout). */
export function applyLang(lang: string, root?: HTMLElement): void {
  try {
    const el = rootElement(root)
    if (!el || typeof lang !== "string" || !lang) return
    if (el.lang !== lang) forgetLanguageNotice() // the product changed language: a later change elsewhere must be reported again
    el.lang = lang
  } catch {
    // ignore
  }
}

/**
 * Browser only: stores and applies a theme picked by the person. If the
 * cookie cannot be stored, the choice still holds for this page. Returns
 * whether the cookie stuck.
 */
export function setTheme(theme: HqTheme): boolean {
  if (!parseTheme(theme)) return false
  try {
    if (typeof window !== "undefined") (window as unknown as Record<string, unknown>)[CHOICE_GLOBAL] = theme
  } catch {
    // ignore
  }
  const stored = writeThemeCookie(theme)
  applyTheme(theme)
  return stored
}

/** Browser only: the theme currently painted on <html>. */
export function getAppliedTheme(root?: HTMLElement): HqTheme | null {
  try {
    const el = rootElement(root)
    if (!el) return null
    return el.classList.contains("dark") ? "dark" : "light"
  } catch {
    return null
  }
}

const NOTIFIED_KEY = "hq-prefs-lang-notified"
let memoryNotified: string | null = null
let noticeEpoch = 0

function sessionSet(key: string, value: string | null): void {
  try {
    if (typeof sessionStorage === "undefined") return
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {
    // ignore
  }
}

/** Last language reported: sessionStorage when usable, else this page's memory. */
function noticeGet(): string | null {
  try {
    if (typeof sessionStorage !== "undefined") return sessionStorage.getItem(NOTIFIED_KEY)
  } catch {
    // blocked storage
  }
  return memoryNotified
}

/**
 * Browser only: forgets the last language reported by `startPreferencesSync`
 * and makes every running sync look again on the next return. Called by
 * `applyLang` when `<html lang>` changes and by the shared selector after a
 * choice; a product that changes language some other way calls it too.
 */
export function forgetLanguageNotice(): void {
  memoryNotified = null
  noticeEpoch++
  sessionSet(NOTIFIED_KEY, null)
}

/**
 * Browser only. When the tab comes back (`visibilitychange` → visible,
 * `focus`, or `pageshow` from the back/forward cache) re-reads the cookies:
 * re-applies the theme (a change made in another product shows without
 * reloading) and, when `hq_lang` holds a valid language different from the
 * one painted (`getLang()`), calls `onLangChange` — once per value: the
 * last value reported is remembered (sessionStorage), so a product whose
 * server ignores the cookie does not reload on every return. Without a
 * known painted language (`getLang` absent or empty) it never reports. One
 * return fires several events; only the first acts. A choice made on this
 * page (`setTheme`, the shared selector, `applyLang` with a new language)
 * never hides the next change made elsewhere. Returns a cleanup.
 */
export function startPreferencesSync(options: {
  getLang?: () => string | null | undefined
  onLangChange?: (lang: string) => void
  supported?: SupportedLanguages
}): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") return () => {}
  // What was last looked at: both cookies, what the page paints (theme and
  // language) and the notice epoch. Saved as it should be AFTER acting, so a
  // choice made on this page (cookie and paint change with no event) never
  // leaves a stale copy that hides the next change made elsewhere.
  let lastSeen: string | undefined
  const state = (themeCookie: string | null, langCookie: string | null, painted: string | null | undefined) =>
    `${themeCookie}|${getAppliedTheme()}|${langCookie}|${painted ?? ""}|${noticeEpoch}`
  const check = () => {
    const cookies = documentCookie()
    const themeCookie = readCookie(cookies, HQ_THEME_COOKIE)
    const langCookie = readCookie(cookies, HQ_LANG_COOKIE)
    const painted = options.getLang?.()
    if (state(themeCookie, langCookie, painted) === lastSeen) return
    applyTheme(getBrowserTheme())
    lastSeen = state(themeCookie, langCookie, painted)
    if (!options.onLangChange) return
    const lang = readLangCookie(cookies, options.supported)
    if (!painted || !lang) return
    if (lang === painted) {
      memoryNotified = null
      sessionSet(NOTIFIED_KEY, null)
      return
    }
    const notified = noticeGet()
    if (notified === lang) return
    memoryNotified = lang
    sessionSet(NOTIFIED_KEY, lang)
    lastSeen = state(themeCookie, langCookie, lang) // expected once the product follows
    options.onLangChange(lang)
  }
  const onVisible = () => {
    if (document.visibilityState === "visible") check()
  }
  const onPageShow = (event: Event) => {
    if ((event as PageTransitionEvent).persisted) {
      lastSeen = undefined // the page was frozen: check again even if nothing seems to change
      check()
    }
  }
  try {
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("focus", check)
    window.addEventListener("pageshow", onPageShow)
  } catch {
    return () => {}
  }
  return () => {
    document.removeEventListener("visibilitychange", onVisible)
    window.removeEventListener("focus", check)
    window.removeEventListener("pageshow", onPageShow)
  }
}
