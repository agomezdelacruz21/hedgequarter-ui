// Shared theme / language preferences: the pure contract of
// `logins-homogeneos.md` § 3, plus the browser writers on a fake document.
//   npm test
import { test } from "node:test"
import assert from "node:assert/strict"

import {
  HQ_LANGUAGES,
  applyLang,
  countCookie,
  getBrowserTheme,
  languageCodes,
  preferenceRenewalHeaders,
  cookieDomainFor,
  getServerPreferences,
  matchLanguage,
  parseAcceptLanguage,
  parseLang,
  parseTheme,
  readCookie,
  readLangCookie,
  readThemeCookie,
  resolveLanguage,
  resolveTheme,
  serializePreferenceCookie,
  setTheme,
  startPreferencesSync,
  writeLangCookie,
  writeThemeCookie,
} from "../src/preferences.ts"
import { installFakeBrowser } from "./support/fake-browser.ts"

// ── Reading and validating ──────────────────────────────────────────────

test("readCookie finds a cookie among others and returns the value as is", () => {
  const header = "a=1; hq_theme=dark;hq_lang = es ; x=%20y; q=\"light\""
  assert.equal(readCookie(header, "hq_theme"), "dark")
  assert.equal(readCookie(header, "hq_lang"), "es")
  assert.equal(readCookie(header, "x"), "%20y") // no %-decoding
  assert.equal(readCookie(header, "q"), '"light"') // no unquoting
  assert.equal(readCookie(header, "missing"), null)
  assert.equal(readCookie("xhq_theme=dark; hq_themex=light", "hq_theme"), null)
  for (const empty of ["", null, undefined, 42 as unknown as string]) assert.equal(readCookie(empty, "hq_theme"), null)
})

test("duplicated cookie: the LAST copy wins (as Next and Starlette read it)", () => {
  assert.equal(readCookie("hq_theme=dark; hq_theme=light", "hq_theme"), "light")
  assert.equal(readThemeCookie("hq_theme=light; other=1; hq_theme=dark"), "dark")
  assert.equal(readThemeCookie("hq_theme=light; hq_theme=pink"), null, "the last one decides, even if invalid")
  assert.equal(countCookie("hq_theme=a; x=1; hq_theme=b", "hq_theme"), 2)
  assert.equal(countCookie("x=1", "hq_theme"), 0)
})

test("validation is exact on the raw value: encoded or quoted values are invalid", () => {
  for (const raw of ["%64ark", "%22dark%22", '"dark"', "dark%20", "DARK"]) {
    assert.equal(readThemeCookie(`hq_theme=${raw}`), null, raw)
  }
  for (const raw of ["%65s", '"es"', "es%00"]) assert.equal(readLangCookie(`hq_lang=${raw}`), null, raw)
})

test("odd hq_theme values are rejected", () => {
  assert.equal(parseTheme("light"), "light")
  assert.equal(parseTheme("dark"), "dark")
  for (const bad of ["", " dark", "dark ", "Dark", "DARK", "system", "auto", "1", "null", "undefined", "<script>", "dark;light"]) {
    assert.equal(parseTheme(bad), null, JSON.stringify(bad))
  }
  for (const bad of [null, undefined, 1, true, {}, ["dark"]]) assert.equal(parseTheme(bad), null)
  assert.equal(readThemeCookie("hq_theme=system"), null)
  assert.equal(readThemeCookie("hq_theme="), null)
  assert.equal(readThemeCookie("hq_theme"), null)
  assert.equal(readThemeCookie("hq_theme=light"), "light")
})

test("odd hq_lang values are rejected; the list of languages is a parameter", () => {
  assert.equal(parseLang("es"), "es")
  assert.equal(parseLang("en"), "en")
  for (const bad of ["", "ES", "Es", "es-ES", "es_ES", "fr", "e", "en ", "*", "../es"]) {
    assert.equal(parseLang(bad), null, JSON.stringify(bad))
  }
  assert.equal(parseLang(7), null)
  assert.equal(parseLang("fr", ["es", "en", "fr"]), "fr")
  assert.equal(parseLang("fr", [...HQ_LANGUAGES, { code: "fr", label: "Français" }]), "fr")
  assert.equal(parseLang("en", ["es"]), null)
  assert.equal(parseLang("fr", [null, undefined, "es", { code: "fr", label: "Français" }]), "fr")
  assert.deepEqual(languageCodes([null, "es", undefined, { code: "en", label: "English" }, ""]), ["es", "en"])
  assert.equal(readLangCookie("hq_lang=es"), "es")
  assert.equal(readLangCookie("hq_lang=de"), null)
})

test("default languages: Español, English, each named in its own language", () => {
  assert.deepEqual(HQ_LANGUAGES, [
    { code: "es", label: "Español" },
    { code: "en", label: "English" },
  ])
})

// ── Theme table (contract § 3) ──────────────────────────────────────────

test("theme: valid cookie wins; otherwise OS light = light; anything else = dark", () => {
  const cases: [unknown, boolean | null | undefined, string][] = [
    ["light", true, "light"],
    ["light", false, "light"],
    ["light", null, "light"],
    ["dark", true, "dark"],
    ["dark", false, "dark"],
    ["dark", null, "dark"],
    [null, true, "light"],
    [null, false, "dark"],
    [null, null, "dark"],
    [undefined, undefined, "dark"],
    ["system", true, "light"],
    ["system", false, "dark"],
    ["garbage", null, "dark"],
    ["", true, "light"],
  ]
  for (const [cookie, prefersLight, expected] of cases) {
    assert.equal(resolveTheme({ cookie, prefersLight }), expected, `${String(cookie)} / ${String(prefersLight)}`)
  }
})

// ── Language table (contract § 3) ───────────────────────────────────────

test("Accept-Language is parsed by q, then by position; q=0 and * dropped", () => {
  assert.deepEqual(parseAcceptLanguage("fr-CH, fr;q=0.9, en;q=0.8, de;q=0.7, *;q=0.5"), ["fr-ch", "fr", "en", "de"])
  assert.deepEqual(parseAcceptLanguage("en;q=0.5, es"), ["es", "en"])
  assert.deepEqual(parseAcceptLanguage("es;q=0, en"), ["en"])
  assert.deepEqual(parseAcceptLanguage("en;q=abc, es;q=0.4"), ["es"])
  assert.deepEqual(parseAcceptLanguage(""), [])
  assert.deepEqual(parseAcceptLanguage(null), [])
})

test("language: valid cookie → first supported browser language → en", () => {
  const cases: [unknown, string | readonly string[] | null, string][] = [
    ["es", "en-US,en;q=0.9", "es"],
    ["en", "es-ES,es;q=0.9", "en"],
    [null, "es-ES,es;q=0.9,en;q=0.8", "es"],
    [null, "fr-FR,fr;q=0.9,es;q=0.5,en;q=0.4", "es"], // first SUPPORTED
    [null, "en-GB", "en"],
    [null, "es-419", "es"],
    [null, "fr-FR,de", "en"], // none supported
    [null, "", "en"],
    [null, null, "en"],
    [null, "*", "en"],
    [null, "es;q=0, fr", "en"], // q=0 means "not this one"
    ["fr", "es", "es"], // unsupported cookie ignored
    ["ES", "en", "en"], // wrong case ignored
    ["", "es", "es"],
    [null, ["es-AR", "en"], "es"], // navigator.languages
    [null, ["de-DE", "en-US"], "en"],
    [null, ["fr"], "en"],
    [null, [], "en"],
  ]
  for (const [cookie, accepted, expected] of cases) {
    assert.equal(resolveLanguage({ cookie, accepted }), expected, `${String(cookie)} / ${JSON.stringify(accepted)}`)
  }
  assert.equal(resolveLanguage({ accepted: "fr", supported: ["es", "en", "fr"] }), "fr")
  assert.equal(matchLanguage("fr, es"), "es")
})

test("getServerPreferences: theme only from the cookie, language from cookie or header", () => {
  assert.deepEqual(getServerPreferences({ cookie: "hq_theme=light; hq_lang=es", acceptLanguage: "en" }), {
    theme: "light",
    lang: "es",
    langFromCookie: true,
  })
  assert.deepEqual(getServerPreferences({ cookie: "other=1", acceptLanguage: "es-ES,es;q=0.9" }), {
    theme: null,
    lang: "es",
    langFromCookie: false,
  })
  assert.deepEqual(getServerPreferences({}), { theme: null, lang: "en", langFromCookie: false })
  assert.deepEqual(getServerPreferences({ cookie: "hq_theme=pink; hq_lang=xx", acceptLanguage: "fr" }), {
    theme: null,
    lang: "en",
    langFromCookie: false,
  })
})

// ── Domain rule ─────────────────────────────────────────────────────────

test("Domain=.hedgequarter.com only on hedgequarter.com and its subdomains", () => {
  for (const host of [
    "hedgequarter.com",
    "ledger.hedgequarter.com",
    "auth.hedgequarter.com",
    "LEDGER.HedgeQuarter.COM",
    "auth.hedgequarter.com:443", // Host header
    "a.b.hedgequarter.com",
  ]) {
    assert.equal(cookieDomainFor(host), ".hedgequarter.com", host)
  }
  for (const host of [
    "localhost",
    "localhost:3000",
    "127.0.0.1",
    "[::1]:3000",
    "ledger-git-main-agomezdelacruz21.vercel.app",
    "hedgequarter-ledger.vercel.app",
    "evilhedgequarter.com", // trap: no dot before the name
    "hedgequarter.com.evil.com",
    "hedgequarter.co",
    "xhedgequarter.com",
    "ledger.hedgequarter.community",
    "ledger.hedgequarter.com.", // trailing dot: no Domain
    "hedgequarter.com.",
    "led_ger.hedgequarter.com", // outside [a-z0-9.-]
    "ledger.hedgequarter.com/x",
    "ledger hedgequarter.com",
    "",
    null,
    undefined,
  ]) {
    assert.equal(cookieDomainFor(host), undefined, String(host))
  }
})

test("serialized cookie carries exactly the contract's attributes", () => {
  assert.equal(
    serializePreferenceCookie("hq_theme", "dark", { host: "ledger.hedgequarter.com", secure: true }),
    "hq_theme=dark; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.hedgequarter.com; Secure"
  )
  assert.equal(
    serializePreferenceCookie("hq_lang", "es", { host: "localhost", secure: false }),
    "hq_lang=es; Path=/; Max-Age=31536000; SameSite=Lax"
  )
  assert.equal(
    serializePreferenceCookie("hq_theme", "light", { host: "evilhedgequarter.com", secure: true }),
    "hq_theme=light; Path=/; Max-Age=31536000; SameSite=Lax; Secure"
  )
  assert.doesNotMatch(serializePreferenceCookie("hq_theme", "dark", { host: "hedgequarter.com", secure: true }), /HttpOnly/i)
})

// ── Browser writers (fake document) ─────────────────────────────────────

test("writeThemeCookie / writeLangCookie write the contract cookie and refuse odd values", () => {
  const b = installFakeBrowser({ hostname: "grid.hedgequarter.com", protocol: "https:" })
  try {
    assert.equal(writeThemeCookie("light"), true)
    assert.deepEqual(b.sets, [
      "hq_theme=; Path=/; Max-Age=0; SameSite=Lax; Secure", // host-only copy expired first
      "hq_theme=light; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.hedgequarter.com; Secure",
    ])
    assert.equal(writeLangCookie("es"), true)
    assert.equal(b.jar.get("hq_lang"), "es")
    assert.equal(writeThemeCookie("system" as never), false)
    assert.equal(writeLangCookie("fr"), false)
    assert.equal(b.sets.length, 4)
  } finally {
    b.uninstall()
  }
})

test("writers survive blocked cookies and report false", () => {
  const b = installFakeBrowser({ cookiesBlocked: true })
  try {
    assert.equal(writeThemeCookie("dark"), false)
    assert.doesNotThrow(() => setTheme("dark"))
    assert.equal(b.root.classList.contains("dark"), true)
  } finally {
    b.uninstall()
  }
})

test("setTheme stores and paints: dark class and color-scheme on <html>", () => {
  const b = installFakeBrowser({ hostname: "localhost", protocol: "http:" })
  try {
    setTheme("dark")
    assert.equal(b.root.classList.contains("dark"), true)
    assert.equal(b.root.style.colorScheme, "dark")
    assert.equal(b.sets.at(-1), "hq_theme=dark; Path=/; Max-Age=31536000; SameSite=Lax")
    setTheme("light")
    assert.equal(b.root.classList.contains("dark"), false)
    assert.equal(b.root.style.colorScheme, "light")
  } finally {
    b.uninstall()
  }
})

test("startPreferencesSync: on return to the tab, re-applies the theme and reports a new language", () => {
  const b = installFakeBrowser({ cookie: "hq_theme=dark; hq_lang=es" })
  try {
    const seen: string[] = []
    let current = "es"
    const stop = startPreferencesSync({ getLang: () => current, onLangChange: (l) => seen.push(l) })
    b.root.classList.add("dark")
    // another product switched to light and English
    b.jar.set("hq_theme", "light")
    b.jar.set("hq_lang", "en")
    b.visibilityState = "hidden"
    b.dispatch(b.document, "visibilitychange")
    assert.equal(b.root.classList.contains("dark"), true, "hidden: nothing happens")
    b.visibilityState = "visible"
    b.dispatch(b.document, "visibilitychange")
    assert.equal(b.root.classList.contains("dark"), false)
    assert.deepEqual(seen, ["en"])
    current = "en"
    b.dispatch(b.window, "focus")
    assert.deepEqual(seen, ["en"], "same language: no callback")
    b.jar.set("hq_lang", "zz")
    b.dispatch(b.window, "focus")
    assert.deepEqual(seen, ["en"], "invalid language: no callback")
    stop()
    b.jar.set("hq_theme", "dark")
    b.dispatch(b.window, "focus")
    assert.equal(b.root.classList.contains("dark"), false, "stopped")
  } finally {
    b.uninstall()
  }
})

test("writing on a hedgequarter host removes a stale host-only copy, so the choice sticks", () => {
  // shared copy written first, a stale host-only copy later: the host-only one is read
  const b = installFakeBrowser({
    hostname: "ledger.hedgequarter.com",
    protocol: "https:",
    copies: [
      { name: "hq_theme", value: "dark", domain: ".hedgequarter.com" },
      { name: "hq_theme", value: "light" },
    ],
  })
  try {
    assert.equal(getBrowserTheme(), "light")
    assert.equal(writeThemeCookie("dark"), true)
    assert.deepEqual(b.jar.copies("hq_theme"), [{ domain: ".hedgequarter.com", value: "dark" }])
    assert.equal(getBrowserTheme(), "dark")
  } finally {
    b.uninstall()
  }
})

test("on localhost a write is host-only and expires nothing", () => {
  const b = installFakeBrowser({ hostname: "localhost" })
  try {
    writeLangCookie("en")
    assert.deepEqual(b.sets, ["hq_lang=en; Path=/; Max-Age=31536000; SameSite=Lax"])
  } finally {
    b.uninstall()
  }
})

// ── Server renewal ──────────────────────────────────────────────────────

test("renewal: Set-Cookie for each VALID preference, same value, contract attributes", () => {
  assert.deepEqual(
    preferenceRenewalHeaders({ cookie: "a=1; hq_theme=light; hq_lang=es", host: "grid.hedgequarter.com", secure: true }),
    [
      "hq_theme=light; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.hedgequarter.com; Secure",
      "hq_lang=es; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.hedgequarter.com; Secure",
    ]
  )
  assert.deepEqual(preferenceRenewalHeaders({ cookie: "hq_lang=en", host: "localhost:3000", secure: false }), [
    "hq_lang=en; Path=/; Max-Age=31536000; SameSite=Lax",
  ])
  assert.deepEqual(preferenceRenewalHeaders({ cookie: "hq_theme=dark", host: "evilhedgequarter.com", secure: true }), [
    "hq_theme=dark; Path=/; Max-Age=31536000; SameSite=Lax; Secure",
  ])
})

test("renewal: nothing for absent or invalid preferences", () => {
  assert.deepEqual(preferenceRenewalHeaders({ cookie: "", host: "ledger.hedgequarter.com", secure: true }), [])
  assert.deepEqual(preferenceRenewalHeaders({ cookie: null, host: "ledger.hedgequarter.com" }), [])
  assert.deepEqual(
    preferenceRenewalHeaders({ cookie: "hq_theme=system; hq_lang=fr; hq_x=1", host: "ledger.hedgequarter.com", secure: true }),
    []
  )
  assert.deepEqual(preferenceRenewalHeaders({ cookie: "hq_theme=%64ark", host: "ledger.hedgequarter.com" }), [])
  assert.deepEqual(preferenceRenewalHeaders({ cookie: "hq_lang=fr", host: "localhost", supported: ["es", "en", "fr"] }), [
    "hq_lang=fr; Path=/; Max-Age=31536000; SameSite=Lax",
  ])
})

test("renewal with two copies: the last value, and the host-only copy expired first (hedgequarter only)", () => {
  assert.deepEqual(
    preferenceRenewalHeaders({ cookie: "hq_theme=dark; hq_theme=light", host: "ledger.hedgequarter.com", secure: true }),
    [
      "hq_theme=; Path=/; Max-Age=0; SameSite=Lax; Secure",
      "hq_theme=light; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.hedgequarter.com; Secure",
    ]
  )
  assert.deepEqual(preferenceRenewalHeaders({ cookie: "hq_theme=dark; hq_theme=light", host: "localhost" }), [
    "hq_theme=light; Path=/; Max-Age=31536000; SameSite=Lax",
  ])
})

// ── Blocked cookies, <html lang>, sync details ──────────────────────────

test("blocked cookies: the chosen theme holds for the page, also when the tab comes back", () => {
  const b = installFakeBrowser({ cookiesBlocked: true, prefersLight: true })
  try {
    const stop = startPreferencesSync({})
    assert.equal(setTheme("dark"), false)
    assert.equal(getBrowserTheme(), "dark")
    b.dispatch(b.window, "focus")
    assert.equal(b.root.classList.contains("dark"), true)
    stop()
  } finally {
    b.uninstall()
  }
})

test("applyLang sets <html lang>", () => {
  const b = installFakeBrowser()
  try {
    applyLang("es")
    assert.equal(b.root.lang, "es")
    applyLang("")
    assert.equal(b.root.lang, "es", "empty value ignored")
  } finally {
    b.uninstall()
  }
})

test("sync: no language report without a known painted language", () => {
  const b = installFakeBrowser({ cookie: "hq_lang=en" })
  try {
    const seen: string[] = []
    const stop = startPreferencesSync({ onLangChange: (l) => seen.push(l) })
    b.dispatch(b.window, "focus")
    const stop2 = startPreferencesSync({ getLang: () => "", onLangChange: (l) => seen.push(l) })
    b.dispatch(b.window, "focus")
    assert.deepEqual(seen, [])
    stop()
    stop2()
  } finally {
    b.uninstall()
  }
})

test("sync: one return fires visibilitychange and focus, but acts once", () => {
  const b = installFakeBrowser({ cookie: "hq_lang=en" })
  try {
    const seen: string[] = []
    startPreferencesSync({ getLang: () => "es", onLangChange: (l) => seen.push(l) })
    b.dispatch(b.document, "visibilitychange")
    b.dispatch(b.window, "focus")
    assert.deepEqual(seen, ["en"])
  } finally {
    b.uninstall()
  }
})

test("sync: reports each value once per tab, even across reloads (server that ignores the cookie)", () => {
  const session: Record<string, string> = {}
  const seen: string[] = []
  for (let page = 0; page < 3; page++) {
    // every page load the server keeps painting "es" while the cookie says "en"
    const b = installFakeBrowser({ cookie: "hq_lang=en", session })
    try {
      startPreferencesSync({ getLang: () => "es", onLangChange: (l) => seen.push(l) })
      b.dispatch(b.window, "focus")
    } finally {
      b.uninstall()
    }
  }
  assert.deepEqual(seen, ["en"])

  // a new value is reported again
  const b = installFakeBrowser({ cookie: "hq_lang=en", session })
  try {
    startPreferencesSync({ getLang: () => "es", onLangChange: (l) => seen.push(l), supported: ["es", "en", "fr"] })
    b.jar.set("hq_lang", "fr")
    b.dispatch(b.window, "focus")
    assert.deepEqual(seen, ["en", "fr"])
  } finally {
    b.uninstall()
  }
})

test("sync: pageshow from the back/forward cache re-checks; a normal pageshow does not", () => {
  const b = installFakeBrowser({ cookie: "hq_theme=dark" })
  try {
    startPreferencesSync({})
    b.dispatch(b.window, "pageshow", { persisted: false })
    assert.equal(b.root.classList.contains("dark"), false, "not persisted: ignored")
    b.dispatch(b.window, "pageshow", { persisted: true })
    assert.equal(b.root.classList.contains("dark"), true)
  } finally {
    b.uninstall()
  }
})
