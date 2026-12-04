// The <head> boot script: valid JavaScript, same answers as `resolveTheme`,
// one-off move of the old localStorage / cookie values, safe when storage
// or cookies are blocked, and re-applies the theme when the tab returns.
//   npm test
import { test } from "node:test"
import assert from "node:assert/strict"
import vm from "node:vm"

import { hqPreferencesScript } from "../src/preferences-script.ts"
import { readCookie, resolveTheme } from "../src/preferences.ts"
import { createFakeBrowser, type FakeBrowserOptions } from "./support/fake-browser.ts"

const LS = String.fromCharCode(0x2028)

function boot(options: FakeBrowserOptions, script = hqPreferencesScript()) {
  const b = createFakeBrowser(options)
  const context = vm.createContext({ document: b.document, window: b.window, location: b.location })
  vm.runInContext(script, context)
  return Object.assign(b, { theme: () => (b.root.classList.contains("dark") ? "dark" : "light") })
}

test("the script is valid JavaScript (default and with options)", () => {
  assert.doesNotThrow(() => new vm.Script(hqPreferencesScript()))
  assert.doesNotThrow(
    () =>
      new vm.Script(
        hqPreferencesScript({ legacyThemeKeys: ["ledger-theme"], legacyLangKeys: ["grid-lang"], legacyLangCookies: ["locale"] })
      )
  )
})

test("no option value can close the <script> element", () => {
  const s = hqPreferencesScript({ legacyThemeKeys: ["</script><script>alert(1)</script>", "a" + LS + "b"] })
  assert.doesNotMatch(s, /<\/script/i)
  assert.doesNotMatch(s, new RegExp(LS))
  assert.doesNotThrow(() => new vm.Script(s))
})

test("theme painted = resolveTheme, for every cookie × OS case", () => {
  const cookies = [null, "light", "dark", "system", "LIGHT", "", "%22dark%22", '"light"']
  const os: (boolean | null)[] = [true, false, null]
  for (const c of cookies) {
    for (const p of os) {
      const cookie = c === null ? "" : `other=1; hq_theme=${c}`
      const b = boot({ cookie, prefersLight: p })
      const expected = resolveTheme({ cookie: readCookie(cookie, "hq_theme"), prefersLight: p })
      assert.equal(b.theme(), expected, `cookie ${c} / OS ${p}`)
      assert.equal(b.root.style.colorScheme, expected)
      assert.equal(b.sets.length, 0, "no legacy keys: never writes")
    }
  }
})

test("no cookie and matchMedia unavailable: dark", () => {
  const b = boot({ prefersLight: "throw" })
  assert.equal(b.theme(), "dark")
  assert.equal(b.root.style.colorScheme, "dark")
})

test("one-off move: old localStorage theme becomes hq_theme and is applied", () => {
  const script = hqPreferencesScript({ legacyThemeKeys: ["ledger-theme"] })
  const b = boot({ storage: { "ledger-theme": "light" }, prefersLight: false }, script)
  assert.equal(b.theme(), "light")
  assert.deepEqual(b.sets, ["hq_theme=light; Path=/; Max-Age=31536000; SameSite=Lax"])

  // next visit: the cookie exists, nothing is written again
  const again = boot({ cookie: "hq_theme=light", storage: { "ledger-theme": "dark" }, prefersLight: false }, script)
  assert.equal(again.theme(), "light")
  assert.equal(again.sets.length, 0)
})

test("move uses the contract's Domain and Secure on hedgequarter.com over https", () => {
  const script = hqPreferencesScript({ legacyThemeKeys: ["sentinel-theme"], legacyLangKeys: ["hq-lang"] })
  const b = boot(
    { hostname: "sentinel.hedgequarter.com", protocol: "https:", storage: { "sentinel-theme": "dark", "hq-lang": "es" } },
    script
  )
  assert.deepEqual(b.sets, [
    "hq_theme=dark; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.hedgequarter.com; Secure",
    "hq_lang=es; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.hedgequarter.com; Secure",
  ])
  const trap = boot({ hostname: "evilhedgequarter.com", protocol: "https:", storage: { "sentinel-theme": "dark" } }, script)
  assert.deepEqual(trap.sets, ["hq_theme=dark; Path=/; Max-Age=31536000; SameSite=Lax; Secure"])
  const preview = boot({ hostname: "ledger-git-x.vercel.app", protocol: "https:", storage: { "sentinel-theme": "light" } }, script)
  assert.deepEqual(preview.sets, ["hq_theme=light; Path=/; Max-Age=31536000; SameSite=Lax; Secure"])
})

test("move ignores odd old values, takes the first valid key, accepts JSON-quoted values", () => {
  const script = hqPreferencesScript({ legacyThemeKeys: ["a", "b", "c"] })
  const sys = boot({ storage: { a: "system" }, prefersLight: true }, hqPreferencesScript({ legacyThemeKeys: ["a"] }))
  assert.equal(sys.sets.length, 0)
  assert.equal(sys.theme(), "light")
  const second = boot({ storage: { a: "Dark", b: "dark", c: "light" }, prefersLight: true }, script)
  assert.equal(second.theme(), "dark")
  assert.deepEqual(second.sets, ["hq_theme=dark; Path=/; Max-Age=31536000; SameSite=Lax"])
  const quoted = boot({ storage: { a: '"light"' }, prefersLight: false }, script)
  assert.equal(quoted.theme(), "light")
})

test("an invalid hq_theme cookie is replaced by the old valid value", () => {
  const b = boot({ cookie: "hq_theme=pink", storage: { t: "light" } }, hqPreferencesScript({ legacyThemeKeys: ["t"] }))
  assert.equal(b.theme(), "light")
  assert.equal(b.jar.get("hq_theme"), "light")
})

test("one-off move of the language: localStorage first, then old cookies; only supported codes", () => {
  const script = hqPreferencesScript({ legacyLangKeys: ["grid-lang"], legacyLangCookies: ["locale"] })
  const fromStorage = boot({ storage: { "grid-lang": "es" }, cookie: "locale=en" }, script)
  assert.equal(fromStorage.jar.get("hq_lang"), "es")
  const fromCookie = boot({ cookie: "locale=es" }, script)
  assert.equal(fromCookie.jar.get("hq_lang"), "es")
  assert.deepEqual(fromCookie.sets, ["hq_lang=es; Path=/; Max-Age=31536000; SameSite=Lax"])
  const unsupported = boot({ storage: { "grid-lang": "fr" }, cookie: "locale=de" }, script)
  assert.equal(unsupported.sets.length, 0)
  const existing = boot({ cookie: "hq_lang=en; locale=es", storage: { "grid-lang": "es" } }, script)
  assert.equal(existing.sets.length, 0, "a valid hq_lang is never overwritten")
  const invalid = boot({ cookie: "hq_lang=xx; locale=es" }, script)
  assert.equal(invalid.jar.get("hq_lang"), "es")
  const extended = boot({ storage: { "grid-lang": "fr" } }, hqPreferencesScript({ legacyLangKeys: ["grid-lang"], supported: ["es", "en", "fr"] }))
  assert.equal(extended.jar.get("hq_lang"), "fr")
})

test("blocked localStorage: no error, theme from the OS", () => {
  const script = hqPreferencesScript({ legacyThemeKeys: ["ledger-theme"], legacyLangKeys: ["grid-lang"] })
  const b = boot({ storage: "throw", prefersLight: true }, script)
  assert.equal(b.theme(), "light")
  assert.equal(b.sets.length, 0)
})

test("blocked cookies: no error; the old value still paints this page", () => {
  const script = hqPreferencesScript({ legacyThemeKeys: ["ledger-theme"], legacyLangCookies: ["locale"] })
  const b = boot({ cookiesBlocked: true, storage: { "ledger-theme": "dark" }, prefersLight: true }, script)
  assert.equal(b.theme(), "dark")
  const none = boot({ cookiesBlocked: true, prefersLight: true }, script)
  assert.equal(none.theme(), "light")
  assert.doesNotThrow(() => boot({ cookiesBlocked: true, storage: "throw", prefersLight: "throw" }, script))
})

test("back to the tab: re-reads hq_theme (visibilitychange and focus); follows OS changes without a cookie", () => {
  const b = boot({ cookie: "hq_theme=dark", prefersLight: true })
  assert.equal(b.theme(), "dark")
  b.jar.set("hq_theme", "light") // changed in another product
  b.visibilityState = "hidden"
  b.dispatch(b.document, "visibilitychange")
  assert.equal(b.theme(), "dark", "still hidden")
  b.visibilityState = "visible"
  b.dispatch(b.document, "visibilitychange")
  assert.equal(b.theme(), "light")
  b.jar.set("hq_theme", "dark")
  b.dispatch(b.window, "focus")
  assert.equal(b.theme(), "dark")

  const os = boot({ prefersLight: true })
  assert.equal(os.theme(), "light")
  os.setPrefersLight(false)
  assert.equal(os.theme(), "dark")
})
