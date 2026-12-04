// The shared selector: what a server component sends before hydration
// (pressed state only when the server knows the theme, accessible labels in
// es / en, the three layouts), what a click does (on the fake browser), and
// a static check of the source for hand-written colours.
//   npm test   (needs `npm install`: react, react-dom, radix-ui, lucide-react)
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createElement as h } from "react"
import { renderToString } from "react-dom/server"

import { LanguageSelect, PreferencesControls, ThemeToggle, chooseLanguage, chooseTheme } from "../src/preferences-controls.tsx"
import { startPreferencesSync } from "../src/preferences.ts"
import { installFakeBrowser } from "./support/fake-browser.ts"

const pressed = (html: string, option: "light" | "dark") => {
  const m = new RegExp(`<button[^>]*data-theme-option="${option}"[^>]*>`).exec(html)
  assert.ok(m, `button ${option} rendered`)
  return /aria-pressed="true"/.test(m[0])
}

test("ThemeToggle: sun and moon buttons, pressed state from the server's cookie", () => {
  const dark = renderToString(h(ThemeToggle, { lang: "es", initialTheme: "dark" }))
  assert.equal(pressed(dark, "dark"), true)
  assert.equal(pressed(dark, "light"), false)
  assert.match(dark, /role="group"[^>]*aria-label="Tema"/)
  assert.match(dark, /aria-label="Tema claro"/)
  assert.match(dark, /aria-label="Tema oscuro"/)
  assert.match(dark, /type="button"/)

  const light = renderToString(h(ThemeToggle, { lang: "en", initialTheme: "light" }))
  assert.equal(pressed(light, "light"), true)
  assert.match(light, /aria-label="Light theme"/)
  assert.match(light, /aria-label="Dark theme"/)
})

test("ThemeToggle: theme unknown on the server (no cookie) → nothing pressed until the browser knows", () => {
  const html = renderToString(h(ThemeToggle, { lang: "es" }))
  assert.equal(pressed(html, "light"), false)
  assert.equal(pressed(html, "dark"), false)
})

test("ThemeToggle: sidebar variant uses the sidebar tokens", () => {
  const side = renderToString(h(ThemeToggle, { initialTheme: "dark", variant: "sidebar" }))
  assert.match(side, /border-sidebar-border/)
  assert.match(side, /bg-sidebar-accent/)
  const form = renderToString(h(ThemeToggle, { initialTheme: "dark" }))
  assert.doesNotMatch(form, /sidebar-/)
})

test("source has no hand-written colours: semantic tokens only", () => {
  const src = readFileSync(new URL("../src/preferences-controls.tsx", import.meta.url), "utf8")
  assert.doesNotMatch(src, /#[0-9a-f]{3,8}\b/i, "hex colour")
  assert.doesNotMatch(src, /\b(?:rgb|rgba|hsl|hsla|oklch)\(/i, "colour function")
  assert.doesNotMatch(
    src,
    /\b(?:bg|text|border|ring|divide|fill|stroke)-(?:zinc|gray|slate|neutral|stone|black|white|red|fuchsia|pink|purple)(?:-|\b)/,
    "palette colour"
  )
  assert.doesNotMatch(src, /-\[(?:#|rgb|hsl)/, "arbitrary colour value")
})

test("LanguageSelect: globe + current language + chevron, accessible name in that language", () => {
  const es = renderToString(h(LanguageSelect, { value: "es" }))
  assert.match(es, /aria-label="Idioma: Español"/)
  assert.match(es, />Español</)
  assert.match(es, /lucide-globe/)
  assert.match(es, /lucide-chevron-down/)
  assert.match(es, /role="combobox"/)
  assert.match(es, /aria-expanded="false"/)

  const en = renderToString(h(LanguageSelect, { value: "en" }))
  assert.match(en, /aria-label="Language: English"/)
  assert.match(en, />English</)

  const custom = renderToString(
    h(LanguageSelect, { value: "fr", languages: [{ code: "es", label: "Español" }, { code: "fr", label: "Français" }] })
  )
  assert.match(custom, />Français</)
})

test("LanguageSelect icon-only (collapsed sidebar): globe, no text, name in label and tooltip", () => {
  const html = renderToString(h(LanguageSelect, { value: "es", iconOnly: true, variant: "sidebar" }))
  assert.match(html, /aria-label="Idioma: Español"/)
  assert.match(html, /title="Idioma: Español"/)
  assert.doesNotMatch(html, />Español</)
  assert.doesNotMatch(html, /lucide-chevron-down/)
})

test("PreferencesControls: form, sidebar and collapsed sidebar layouts", () => {
  const form = renderToString(h(PreferencesControls, { lang: "es", initialTheme: "light" }))
  assert.match(form, /data-variant="form"/)
  assert.match(form, /justify-center/)
  assert.equal(pressed(form, "light"), true)
  assert.match(form, />Español</)

  const side = renderToString(h(PreferencesControls, { lang: "en", variant: "sidebar", initialTheme: "dark" }))
  assert.match(side, /data-variant="sidebar"/)
  assert.match(side, /justify-start/)
  assert.match(side, />English</)
  assert.doesNotMatch(side, /data-collapsed/)

  const folded = renderToString(h(PreferencesControls, { lang: "es", variant: "sidebar", collapsed: true }))
  assert.match(folded, /data-collapsed="true"/)
  assert.match(folded, /flex-col/)
  assert.doesNotMatch(folded, />Español</)

  // collapsed means nothing on a form
  const formCollapsed = renderToString(h(PreferencesControls, { lang: "es", collapsed: true }))
  assert.doesNotMatch(formCollapsed, /data-collapsed/)
})

// ── What a click does (fake browser) ────────────────────────────────────

test("chooseTheme: stores the cookie, paints <html> and tells the host", () => {
  const b = installFakeBrowser({ hostname: "ledger.hedgequarter.com", protocol: "https:" })
  try {
    const seen: string[] = []
    chooseTheme("light", (t) => seen.push(t))
    assert.equal(b.jar.get("hq_theme"), "light")
    assert.equal(b.root.classList.contains("dark"), false)
    assert.equal(b.root.style.colorScheme, "light")
    chooseTheme("dark", (t) => seen.push(t))
    assert.equal(b.root.classList.contains("dark"), true)
    assert.deepEqual(seen, ["light", "dark"])
  } finally {
    b.uninstall()
  }
})

test("chooseLanguage: writes hq_lang, then calls the host (no reload)", () => {
  const b = installFakeBrowser()
  try {
    const seen: string[] = []
    assert.equal(chooseLanguage("en", { current: "es", onLanguageChange: (l) => seen.push(l) }), true)
    assert.equal(b.jar.get("hq_lang"), "en")
    assert.deepEqual(seen, ["en"])
    assert.equal(b.location.reloads, 0)
  } finally {
    b.uninstall()
  }
})

test("chooseLanguage without a callback reloads; the current language does nothing", () => {
  const b = installFakeBrowser()
  try {
    assert.equal(chooseLanguage("es", { current: "es" }), false)
    assert.equal(b.location.reloads, 0)
    assert.equal(b.sets.length, 0)
    assert.equal(chooseLanguage("en", { current: "es" }), true)
    assert.equal(b.location.reloads, 1)
  } finally {
    b.uninstall()
  }
})

test("chooseLanguage with blocked cookies: no callback, no reload", () => {
  const b = installFakeBrowser({ cookiesBlocked: true })
  try {
    const seen: string[] = []
    assert.equal(chooseLanguage("en", { current: "es", onLanguageChange: (l) => seen.push(l) }), false)
    assert.equal(chooseLanguage("en", { current: "es" }), false)
    assert.deepEqual(seen, [])
    assert.equal(b.location.reloads, 0)
  } finally {
    b.uninstall()
  }
})

test("chooseLanguage refuses a language outside the list", () => {
  const b = installFakeBrowser()
  try {
    assert.equal(chooseLanguage("fr", { current: "es" }), false)
    assert.equal(chooseLanguage("fr", { current: "es", languages: [{ code: "es", label: "Español" }, { code: "fr", label: "Français" }], onLanguageChange: () => {} }), true)
    assert.equal(b.jar.get("hq_lang"), "fr")
  } finally {
    b.uninstall()
  }
})

test("LanguageSelect: the list has a maximum height (scrolls with many languages)", () => {
  const src = readFileSync(new URL("../src/preferences-controls.tsx", import.meta.url), "utf8")
  assert.match(src, /max-h-\[min\(16rem,var\(--radix-select-content-available-height\)\)\]/)
})

test("sync (4 steps, language): after choosing in the shared selector, the next change elsewhere is followed", () => {
  // Trace / Grid: they change language without reloading
  const b = installFakeBrowser({ cookie: "hq_lang=en" })
  try {
    let current = "en" // 1. the product shows English
    const seen: string[] = []
    const stop = startPreferencesSync({ getLang: () => current, onLangChange: (l) => (seen.push(l), (current = l)) })
    b.jar.set("hq_lang", "es") // 2. another product picks Spanish; this one follows
    b.dispatch(b.window, "focus")
    assert.deepEqual(seen, ["es"])
    assert.equal(current, "es")
    // 3. here the person picks English in the shared selector (no event)
    assert.equal(chooseLanguage("en", { current, onLanguageChange: (l) => (current = l) }), true)
    assert.equal(current, "en")
    b.jar.set("hq_lang", "es") // 4. another product picks Spanish again
    b.visibilityState = "visible"
    b.dispatch(b.document, "visibilitychange")
    assert.deepEqual(seen, ["es", "es"])
    assert.equal(current, "es", "Spanish again without reloading")
    stop()
  } finally {
    b.uninstall()
  }
})
