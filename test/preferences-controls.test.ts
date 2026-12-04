// Server render of the shared selector: what a server component sends
// before hydration (pressed state only when the server knows the theme,
// accessible labels in es / en, the three layouts).
//   npm test   (needs `npm install`: react, react-dom, radix-ui, lucide-react)
import { test } from "node:test"
import assert from "node:assert/strict"
import { createElement as h } from "react"
import { renderToString } from "react-dom/server"

import { LanguageSelect, PreferencesControls, ThemeToggle } from "../src/preferences-controls.tsx"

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

test("ThemeToggle: only semantic tokens, sidebar tokens in the sidebar", () => {
  const form = renderToString(h(ThemeToggle, { initialTheme: "dark" }))
  assert.match(form, /border-border/)
  assert.match(form, /bg-accent text-foreground/)
  const side = renderToString(h(ThemeToggle, { initialTheme: "dark", variant: "sidebar" }))
  assert.match(side, /border-sidebar-border/)
  assert.match(side, /bg-sidebar-accent/)
  for (const html of [form, side]) assert.doesNotMatch(html, /#[0-9a-f]{3,6}\b|zinc-|gray-|neutral-/i)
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
