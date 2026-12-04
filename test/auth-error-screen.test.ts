// The common sign-in error screen (fase 2b): server render of the three
// variants in es / en, links, the code line, and a static check that it
// is a server component that never redirects on its own.
//   npm test   (needs `npm install`: react, react-dom, radix-ui, lucide-react)
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createElement as h } from "react"
import { renderToString } from "react-dom/server"

import { AuthErrorScreen, displayableErrorCode } from "../src/auth-error-screen.tsx"

const render = (props: Partial<Parameters<typeof AuthErrorScreen>[0]> = {}) =>
  renderToString(h(AuthErrorScreen, { product: "Ledger", lang: "es", kind: "failed", retryHref: "/auth/launch", ...props }))

const text = (html: string) => html.replace(/<!-- -->/g, "")

test("brand: «Ledger.» with the fuchsia dot and «by hedgequarter»", () => {
  const html = text(render())
  assert.match(html, /Ledger<span aria-hidden="true" class="[^"]*text-sidebar-primary[^"]*">\.<\/span>/)
  assert.match(html, />by hedgequarter</)
})

test("failed / unavailable / denied in Spanish", () => {
  const failed = text(render({ kind: "failed" }))
  assert.match(failed, /<h1[^>]*>No hemos podido iniciar la sesión<\/h1>/)
  assert.match(failed, /Ha fallado la conexión con tu cuenta de hedgequarter\. Vuelve a intentarlo\./)
  assert.match(failed, /data-hq-auth-error="failed"/)

  const down = text(render({ kind: "unavailable" }))
  assert.match(down, /<h1[^>]*>El servicio de entrada no responde<\/h1>/)
  assert.match(down, /Vuelve a intentarlo en unos minutos\./)

  const denied = text(render({ kind: "denied", product: "Grid" }))
  assert.match(denied, /<h1[^>]*>No tienes acceso a Grid<\/h1>/)
  assert.match(denied, /Esta cuenta no puede entrar en Grid\. Si debería, pídeselo al administrador de tu fondo\./)
  for (const html of [failed, down, denied]) {
    assert.match(html, />Reintentar<\/a>/)
    assert.match(html, />Infraestructura para la gestión de fondos</)
  }
})

test("failed / unavailable / denied in English (and any other lang → English)", () => {
  const failed = text(render({ lang: "en" }))
  assert.match(failed, /We couldn(?:&#x27;|')t sign you in/)
  assert.match(failed, />Try again<\/a>/)
  assert.match(failed, />Infrastructure for fund management</)
  assert.match(text(render({ lang: "en", kind: "unavailable" })), /The sign-in service is not responding/)
  assert.match(text(render({ lang: "en", kind: "denied", product: "Trace" })), /You don(?:&#x27;|')t have access to Trace/)
  assert.match(text(render({ lang: "fr" })), /We couldn(?:&#x27;|')t sign you in/)
})

test("«Reintentar» is a plain link to retryHref; unsafe hrefs fall back to /", () => {
  assert.match(render({ retryHref: "/auth/launch?next=%2Fledgers%2F7" }), /<a href="\/auth\/launch\?next=%2Fledgers%2F7"[^>]*>Reintentar<\/a>/)
  assert.match(render({ retryHref: "https://ledger.hedgequarter.com/auth/launch" }), /href="https:\/\/ledger\.hedgequarter\.com\/auth\/launch"/)
  for (const bad of ["javascript:alert(1)", "//evil.com", "/\\evil.com", "data:text/html,x"]) {
    const html = render({ retryHref: bad })
    assert.match(html, /<a href="\/"[^>]*>Reintentar<\/a>/, bad)
    assert.doesNotMatch(html, /evil|javascript:|data:/, bad)
  }
})

test("secondary link: only when given; «Entrar con otra cuenta» or «Todas las plataformas»", () => {
  assert.doesNotMatch(render({ kind: "denied" }), /otra cuenta|Todas las plataformas/)
  const other = render({ kind: "denied", secondaryHref: "/auth/launch?prompt=select_account" })
  assert.match(other, /<a href="\/auth\/launch\?prompt=select_account"[^>]*>Entrar con otra cuenta<\/a>/)
  const hub = render({ kind: "denied", lang: "en", secondaryHref: "https://auth.hedgequarter.com/", secondary: "platforms" })
  assert.match(hub, /<a href="https:\/\/auth\.hedgequarter\.com\/"[^>]*>All platforms<\/a>/)
  assert.doesNotMatch(render({ kind: "denied", secondaryHref: "javascript:alert(1)" }), /otra cuenta|javascript/)
})

test("code line: «Código: callback_failed» in mono; hostile or free text never shown", () => {
  const html = text(render({ code: "callback_failed" }))
  assert.match(html, /<p class="[^"]*font-mono[^"]*">Código: callback_failed<\/p>/)
  assert.match(text(render({ code: "OAuthCallbackError", lang: "en" })), />Code: OAuthCallbackError</)
  assert.doesNotMatch(render(), /Código/)
  for (const bad of ['<img src=x onerror=alert(1)>', '"><script>alert(1)</script>', "Llama al 900 000 000", "a".repeat(65), ""]) {
    const out = render({ code: bad })
    assert.doesNotMatch(out, /<img|<script|onerror|Llama|Código/, bad)
  }
})

test("displayableErrorCode: codes yes, free text no", () => {
  for (const ok of ["access_denied", "OAuthCallbackError", "state", "invalid-request", "hq.auth:504"]) assert.equal(displayableErrorCode(ok), ok)
  for (const no of ["", "a b", "<x>", "x".repeat(65), null, undefined, 3, "é"]) assert.equal(displayableErrorCode(no), null)
})

test("the shared selector sits under the card (form layout), with the server's theme", () => {
  const html = render({ initialTheme: "light" })
  assert.match(html, /data-variant="form"/)
  const light = /<button[^>]*data-theme-option="light"[^>]*>/.exec(html)
  assert.ok(light && /aria-pressed="true"/.test(light[0]))
  assert.ok(html.indexOf("</section>") < html.indexOf('data-variant="form"'), "selector after the card")
  assert.ok(html.indexOf('data-variant="form"') < html.indexOf("Infraestructura"), "footer last")
})

test("server component that never redirects: no 'use client', no location / refresh / timers", () => {
  const src = readFileSync(new URL("../src/auth-error-screen.tsx", import.meta.url), "utf8")
  const code = src.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")
  assert.doesNotMatch(code, /["']use client["']/)
  assert.doesNotMatch(code, /location|http-equiv|refresh|setTimeout|setInterval|useEffect|router|redirect\(/i)
  const html = render()
  assert.doesNotMatch(html, /<meta|<script/)
})

test("semantic tokens only (works with the five products' themes)", () => {
  const src = readFileSync(new URL("../src/auth-error-screen.tsx", import.meta.url), "utf8")
  assert.doesNotMatch(src, /#[0-9a-f]{3,8}\b/i, "hex colour")
  assert.doesNotMatch(src, /\b(?:rgb|rgba|hsl|hsla|oklch)\(/i)
  assert.doesNotMatch(src, /\b(?:bg|text|border|ring|fill|stroke)-(?:zinc|gray|slate|neutral|stone|black|white|red|fuchsia|pink|purple)(?:-|\b)/)
})
