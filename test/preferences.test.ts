// Shared theme / language preferences: the pure contract of
// `logins-homogeneos.md` § 3, plus the browser writers on a fake document.
//   npm test
import { test } from "node:test"
import assert from "node:assert/strict"

import {
  HQ_LANGUAGES,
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

test("readCookie finds a cookie among others, trims, unquotes and decodes", () => {
  const header = "a=1; hq_theme=dark;hq_lang = es ; x=%20y; q=\"light\""
  assert.equal(readCookie(header, "hq_theme"), "dark")
  assert.equal(readCookie(header, "hq_lang"), "es")
  assert.equal(readCookie(header, "x"), " y")
  assert.equal(readCookie(header, "q"), "light")
  assert.equal(readCookie(header, "missing"), null)
  assert.equal(readCookie("xhq_theme=dark; hq_themex=light", "hq_theme"), null)
  assert.equal(readCookie("hq_theme=a; hq_theme=b", "hq_theme"), "a")
  assert.equal(readCookie("hq_theme=%E0%A4%A", "hq_theme"), "%E0%A4%A") // bad escape kept raw
  for (const empty of ["", null, undefined, 42 as unknown as string]) assert.equal(readCookie(empty, "hq_theme"), null)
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
    "ledger.hedgequarter.com.", // trailing dot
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
    assert.equal(b.sets.at(-1), "hq_theme=light; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.hedgequarter.com; Secure")
    assert.equal(writeLangCookie("es"), true)
    assert.equal(b.jar.get("hq_lang"), "es")
    assert.equal(writeThemeCookie("system" as never), false)
    assert.equal(writeLangCookie("fr"), false)
    assert.equal(b.sets.length, 2)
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
