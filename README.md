# @hedgequarter/ui

Shared UI component library for the Hedgequarter ecosystem.

Source-only TypeScript library — consumers process with their own bundler.

## Install

```bash
npm install github:agomezdelacruz21/hedgequarter-ui
```

## Usage

```tsx
import { Button, Card, cn } from "@hedgequarter/ui";
```

## Product menu (sidebar «Hedgequarter» section)

```tsx
import { ProductMenu } from "@hedgequarter/ui";

<ProductMenu
  current="sentinel"                      // this product; never listed
  products={session.user.products}        // `products` claim of the HQ Auth access token
  isSuperadmin={globalRole === "superadmin"} // adds Admin
  collapsed={isCollapsed}                 // w-14 sidebar: monograms/icons, names as tooltips
  locale="es"                             // "es" | "en"
  switchFundHref="/auth/launch?prompt=select_account" // optional; or onSwitchFund
  folded={folded.includes("hedgequarter")} // optional: with onToggleFolded the heading folds the list
  onToggleFolded={() => toggle("hedgequarter")}
/>
```

Since 0.3.0 (26-nov-2026) the section is titled «Hedgequarter» (es and en)
and has no top border: place it right after the sidebar's own sections,
inside the same scrolling area, so it reads as one more section. The host
keeps the folded state (e.g. per browser, like its other sections).

Each product links to its own `/auth/launch` (HQ Auth resolves the fund);
"All products" goes to `https://auth.hedgequarter.com/hub`. No tokens, no
fetches. `origins` and `hubUrl` override the production URLs for local
development; `labels` / `productNames` override the built-in strings.

- `products`: the `products` claim of the person's HQ Auth access token
  (`hq_admin` is read as Admin; unknown slugs are ignored). Products the
  person may not open are never shown.
- Admin appears only with `isSuperadmin` (`global_role === "superadmin"`).
- "Switch fund" appears only with `switchFundHref` or `onSwitchFund`. Pass it
  only when the access token's `eligible_tenant_count` is 2 or more (missing
  claim = 1): HQ Auth's picker shows even with a single fund.
- URL rule: every `href` (`origins`, `hubUrl`, `switchFundHref`) must be an
  `https:`/`http:` URL or a path starting with a single `/` (`origins`: an
  http(s) URL). Anything else drops that entry.

## Theme and language (shared preferences, since 0.4.0)

One theme and one language for all of hedgequarter (plan
`logins-homogeneos.md`, 4-dic-2026). Two cookies readable by every
subdomain, a boot script that paints the theme before the first paint, and
one selector (sun / moon + language drop-down) for sign-in forms and
sidebar feet.

### Cookie contract

Copied as is from the plan (`logins-homogeneos.md` § 3, in Spanish). HQ Auth
and the landing, which cannot import this library, follow it by hand.

- **Contrato de las cookies** (lo cumplen igual la librería, HQ Auth y la landing; no se cambia sin tocar este párrafo):
  - `hq_theme`: `light` | `dark`. Ausente o con otro valor: `light` si el sistema operativo pide claro (`prefers-color-scheme: light`); en cualquier otro caso, `dark`.
  - `hq_lang`: `es` | `en` (lista ampliable). Ausente o con otro valor: el primer idioma admitido de `Accept-Language` / `navigator.languages`; si ninguno, `en`.
  - Atributos: `Path=/; Max-Age=31536000; SameSite=Lax`, `Secure` en https, sin `HttpOnly`. `Domain=.hedgequarter.com` cuando el host es `hedgequarter.com` o un subdominio suyo; en cualquier otro host (localhost, vistas previas), sin `Domain`.
  - El tema se aplica con la clase `dark` en `<html>` y `color-scheme` a juego, antes del primer dibujo.
  - Al volver a una pestaña se relee la cookie y se aplica, para que un cambio hecho en otro producto se vea sin recargar. Eventos: `visibilitychange`, `focus` y `pageshow` (con `persisted`).
  - Añadido tras la revisión de 1a y 1b (4-dic):
    - **Validación exacta sobre el valor tal cual**: sin descodificar `%xx`, sin mayúsculas, sin espacios. Los valores válidos son ASCII simple y nadie los codifica.
    - **Una sola copia.** En hosts de hedgequarter nadie escribe estas cookies sin `Domain`. Quien escribe caduca antes la copia sin dominio del mismo nombre. Si aun así hay dos, **gana la última** (es lo que leen Next y Starlette).
    - **Quién escribe.** El navegador, solo cuando la persona elige (o en el traslado único). Los servidores que pintan páginas **renuevan** con `Set-Cookie` la cookie válida que leen, con los mismos atributos y sin cambiar el valor: Safari recorta a 7 días las cookies escritas desde JavaScript, y la renovación de servidor las devuelve al año. El navegador no renueva por su cuenta (pisaría la de servidor con una de 7 días).
    - **Traslado único de verdad**: tras trasladar una preferencia vieja se deja una marca en `localStorage` (`hq-prefs-migrated`) y no se vuelve a trasladar aunque la cookie desaparezca.
    - Host con punto final: sin `Domain`.
    - Cookies bloqueadas: el tema elegido se aplica igualmente mientras dure la página; no se recarga por un idioma que no se pudo guardar.

Notes for whoever implements it by hand:

- Domain check: `host == "hedgequarter.com"` or `host.endswith(".hedgequarter.com")`
  after dropping the port, only if the host matches `^[a-z0-9.-]+$` and does
  not end in a dot. Never "contains": `evilhedgequarter.com` would pass.
- Valid values are exact: `Dark`, `system`, `es-ES`, `%64ark`, `"dark"` are
  all invalid (treated as absent).
- Expiring the host-only copy: `hq_theme=; Path=/; Max-Age=0; SameSite=Lax`
  (no `Domain`), sent before the shared one.

### Adopting it in a Next product (App Router)

1. `globals.css` must have `@custom-variant dark (&:is(.dark *));` and its
   dark tokens under `.dark` (Tailwind v4). No `data-theme`, no next-themes.
2. Root layout (server component): read the preferences from the raw
   request headers (`getServerPreferencesFromHeaders(await headers())`),
   render `<html>` with them, inline the boot script in `<head>` with the
   product's old keys.
3. Proxy / middleware: append `renewPreferenceCookies(request)` to the
   response. It decides what a document navigation is and which host and
   scheme the browser used; do not rewrite that in the product.
4. Put `<PreferencesControls>` at the foot of the sidebar (and of any
   sign-in form) and `<PreferencesSync>` once per page.
5. Drop the product's own theme/language storage (localStorage keys,
   `locale` cookie writes, next-themes). The old value moves to the cookie
   once, by the script, which then leaves the mark `hq-prefs-migrated` in
   localStorage; the old keys are not deleted (cleanup: fase 5).

```tsx
// app/layout.tsx (server)
import { headers } from "next/headers"
import { getServerPreferencesFromHeaders, hqPreferencesScript } from "@hedgequarter/ui"

const bootScript = hqPreferencesScript({
  legacyThemeKeys: ["ledger-theme"],   // old localStorage key(s) of THIS product
  legacyLangCookies: ["locale"],       // or legacyLangKeys: ["grid-lang"]
})

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // raw Cookie header: cookies().toString() decodes %xx and the contract takes the value as it is
  const { theme, lang } = getServerPreferencesFromHeaders(await headers())
  return (
    <html lang={lang} className={theme === "dark" ? "dark" : undefined}
          style={theme ? { colorScheme: theme } : undefined} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: bootScript }} /></head>
      <body>{children}</body>
    </html>
  )
}

// sidebar footer (client)
import { PreferencesControls, PreferencesSync } from "@hedgequarter/ui"
<PreferencesSync lang={locale} onLanguageChange={() => window.location.reload()} />
<PreferencesControls variant="sidebar" collapsed={isCollapsed} lang={locale} initialTheme={theme} />
```

```ts
// proxy.ts (Next 16) or middleware.ts: renew hq_theme / hq_lang for a year
import { NextResponse, type NextRequest } from "next/server"
import { renewPreferenceCookies } from "@hedgequarter/ui/src/preferences" // plain module: no React in this bundle

export function proxy(request: NextRequest) {   // `middleware` before Next 16
  const response = NextResponse.next()           // or the product's own redirect / rewrite
  for (const header of renewPreferenceCookies(request)) response.headers.append("Set-Cookie", header)
  return response
}
```

Do not pass `request.nextUrl.hostname` / `protocol` to
`preferenceRenewalHeaders` by hand: behind `next start` the URL says
`localhost` even when the browser asked for `trace.hedgequarter.com`, the
cookie would be renewed without `Domain` and that host-only copy would beat
the shared one. `renewPreferenceCookies` takes the host from
`X-Forwarded-Host` (first value), else `Host`, and only then the URL, and
https from `X-Forwarded-Proto`, else the URL.

- **Renewal, only on document navigations** (`isDocumentNavigation`: GET,
  not under `/api` or `/_next`, no `Purpose` / `Sec-Purpose` prefetch
  header, and `Sec-Fetch-Dest: document` or, without it, an `Accept` with
  `text/html`): Safari keeps cookies written from
  JavaScript for 7 days; the server's `Set-Cookie` gives them a year again.
  It renews only valid cookies, with the same value; nothing when there is
  none. With two copies on a hedgequarter host it also expires the
  host-only one. If the product already builds its own response in the
  middleware (redirects, rewrites), append the headers to that response.
  The browser never renews on its own.
- **Read the raw `Cookie` header** on the server (`headers().get("cookie")`
  or `getServerPreferencesFromHeaders`), never `cookies().toString()`: Next
  decodes `%xx` when it serializes (`hq_lang=%65s` would read as `es`).
- `theme` from `getServerPreferences` is `null` when there is no valid
  cookie: only the browser knows the OS setting, so the script decides and
  `<html>` needs `suppressHydrationWarning`. Pass the same value as
  `initialTheme` to the selectors (until the browser knows, neither button
  is pressed).
- `lang` is the language to render. With next-intl, return it from
  `getRequestConfig` (`i18n/request.ts`) instead of reading `locale`.
  During the transition the server reads `hq_lang ?? locale` (decided
  4-dic): the script moves the old language to `hq_lang` on the first
  visit, but that first page was already rendered on the server.
- Changing the language writes `hq_lang` and, by default, reloads the page
  (`onLanguageChange` to do something else). If the cookie could not be
  stored (cookies blocked) nothing happens: no reload for a language that
  was not saved. Sentinel also keeps `User.preferredLanguage` in its
  `onLanguageChange`.
- **Products that translate on the client** (Grid, Trace): read the
  language with `getBrowserLanguage()`, switch in `onLanguageChange`
  instead of reloading, and call `applyLang(lang)` whenever the language
  shown changes: it keeps `<html lang>` right and tells the sync, so a
  later change made in another product is followed again. A product that
  changes language without `applyLang` nor the shared selector calls
  `forgetLanguageNotice()`.
- `<PreferencesSync>` re-applies the theme and calls `onLanguageChange` when
  `hq_lang` changed elsewhere (`visibilitychange`, `focus`, `pageshow` from
  the back/forward cache; one return acts once). It reports each value once
  per tab (remembered in sessionStorage) and never without `lang`; a
  choice made on the page (`setTheme`, the selector, `applyLang`) re-arms
  it, so the next change made elsewhere is followed too. Without
  `onLanguageChange` it syncs only the theme (the boot script also does
  that by itself).
- With cookies blocked, the theme picked on the page holds until the page is
  left (kept in memory; the boot script honours it on tab return).
- **Collapsed sidebar** (`w-14` = 56 px): the control is about 34 px wide,
  so the footer that holds it must not add `px-4`; use the sidebar's
  `px-2` (or none) around `<PreferencesControls collapsed>`.
- The barrel (`@hedgequarter/ui`) is fine everywhere, including Grid on
  Next 14 (it already imports it). The plain modules
  `@hedgequarter/ui/src/preferences` and `/src/preferences-script` hold no
  React and can be imported from any server code.

### API

| Export | What it does |
|---|---|
| `hqPreferencesScript({ legacyThemeKeys?, legacyLangKeys?, legacyLangCookies?, supported? })` | Boot script text for `<head>`. Moves an old value to the cookie once; applies the theme; re-applies on tab return and OS change. Safe with blocked cookies/storage. |
| `getServerPreferencesFromHeaders(headers, { supported? })` | `{ theme: HqTheme \| null, lang, langFromCookie }` from the raw `Cookie` and `Accept-Language` of anything with `get()` (`await headers()`, `request.headers`). |
| `getServerPreferences({ cookie, acceptLanguage, supported? })` | The same from the two header strings. |
| `resolveTheme({ cookie, prefersLight })`, `resolveLanguage({ cookie, accepted, supported? })` | The contract's fallbacks, pure. |
| `readThemeCookie(cookies)`, `readLangCookie(cookies, supported?)`, `readCookie` (last copy, raw), `countCookie`, `parseTheme`, `parseLang`, `parseAcceptLanguage`, `matchLanguage`, `languageCodes` | Read/validate. |
| `renewPreferenceCookies(request, { supported? })` | For the proxy / middleware: on a document navigation, the `Set-Cookie` values that renew the valid `hq_theme` / `hq_lang` (public host and scheme from the forwarding headers); otherwise `[]`. `request`: anything with `method`, `url` and `headers.get()`; no dependency on `next`. |
| `isDocumentNavigation(request)` | The rule above, alone. |
| `preferenceRenewalHeaders({ cookie, host, secure, supported? })` | The same renewal from values you already have (no navigation check). |
| `cookieDomainFor(host)`, `serializePreferenceCookie(name, value, { host, secure })`, `expireHostOnlyCookie(name, { secure })` | The Domain rule and the full cookie strings (also for `Set-Cookie`). |
| `setTheme(theme)`, `writeThemeCookie`, `writeLangCookie`, `applyTheme`, `applyLang`, `getBrowserTheme`, `getBrowserLanguage`, `startPreferencesSync`, `forgetLanguageNotice` | Browser helpers; never throw. `setTheme` and the writers return whether the cookie stuck. |
| `chooseTheme(theme, onThemeChange?)`, `chooseLanguage(lang, { current, languages, onLanguageChange })` | What the selector's clicks do, for hosts with their own UI. |
| `<PreferencesControls lang initialTheme? variant="form"\|"sidebar" collapsed? languages? onLanguageChange? onThemeChange? />` | Both selectors, as in the mockup. |
| `<ThemeToggle>`, `<LanguageSelect value direction?="down"\|"up"\|"right" iconOnly?>` | The two pieces alone. |
| `<PreferencesSync lang onLanguageChange? />`, `usePreferencesSync`, `useHqTheme(initialTheme)` | Sync and the painted theme as React state. |
| `HQ_LANGUAGES` | `[{ code: "es", label: "Español" }, { code: "en", label: "English" }]`; pass `languages` / `supported` to change it. |

Accessible labels ship in es / en (`PREFERENCES_LABELS`, in the plain
module), chosen by `lang`. `HQ_MIGRATED_KEY` = `"hq-prefs-migrated"`.

## Entry and error screen (since 0.5.0)

Plan `logins-homogeneos.md`, fase 2: products have no front page with a
button any more.

**The entry without a local session** starts the sign-in flow straight
away (the product's `/auth/launch` → HQ Auth `/auth/authorize`). HQ Auth
signs in silently when there is a central session and shows its form when
there is not. Keep the deep link: pass `safeNextPath(next)` on, and back
from the callback send the person to it.

- `signed_out=1` on the entry (sign-out ends there): if
  `signedOutNotice(searchParams)`, add `hq_notice=signed_out` to the
  `/auth/authorize` request; HQ Auth shows «Has cerrado sesión» above the
  form. Any other value is ignored.
- `?error=` on the entry (the callback failed, HQ Auth said no) or HQ Auth
  not answering in time: **do not start the flow**; paint
  `<AuthErrorScreen>` instead. That screen never redirects or retries on
  its own (no timer, no meta refresh, no client redirect): that is what
  keeps a failing sign-in from looping. «Reintentar» is a plain link the
  person clicks.

```tsx
// app/page.tsx (the product's entry, server component)
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { AuthErrorScreen, authErrorKind, getServerPreferencesFromHeaders, safeNextPath, signedOutNotice } from "@hedgequarter/ui"

export default async function Entry({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const next = safeNextPath(params.next, "/dashboard")
  const kind = authErrorKind(params.error)
  if (kind) {
    const { lang, theme } = getServerPreferencesFromHeaders(await headers())
    return (
      <AuthErrorScreen product="Ledger" lang={lang} initialTheme={theme} kind={kind}
        code={typeof params.error === "string" ? params.error : null}
        retryHref={`/auth/launch?next=${encodeURIComponent(next)}`}
        secondaryHref={kind === "denied" ? "/auth/launch?prompt=select_account" : null} />
    )
  }
  // (a product with a local session goes straight to `next` before this)
  const launch = new URLSearchParams({ next })
  if (signedOutNotice(params)) launch.set("hq_notice", "signed_out")
  redirect(`/auth/launch?${launch}`)
}
```

`AuthErrorScreen` props:

| Prop | |
|---|---|
| `product` | Name as shown: «Ledger.» + «by hedgequarter», as on HQ Auth's form. |
| `lang`, `initialTheme?` | From `getServerPreferencesFromHeaders`. The shared selector (`PreferencesControls variant="form"`) sits under the card. |
| `kind` | `failed` (could not sign in), `unavailable` (the sign-in service does not answer), `denied` (this account cannot open this product). Texts in es / en inside the library (`AUTH_ERROR_LABELS`). |
| `code?` | The `?error=` code, shown in mono for support («Código: callback_failed»), only if it looks like a code (letters, digits, `_ . : -`, ≤ 64): free text from a link is never painted. |
| `retryHref` | Where «Reintentar» goes (normally the product's `/auth/launch?next=…`). A path starting with one `/` or an http(s) URL; anything else becomes `/`. |
| `secondaryHref?`, `secondary?` | Second link under the button, meant for `denied`: «Entrar con otra cuenta» (`"other-account"`, default; e.g. `/auth/launch?prompt=select_account`) or «Todas las plataformas» (`"platforms"`; HQ Auth's home). |
| `languages?`, `onLanguageChange?` | As in `PreferencesControls`; `onLanguageChange` only from a client component (a function cannot cross from the server). |

It is a server component (no `"use client"`; only the selector inside
runs on the client), uses the semantic tokens only (`bg-background`,
`bg-card`, `border-border`, `bg-primary`, `text-muted-foreground`, the dot
in `text-sidebar-primary`) and fills the viewport (`min-h-svh`). The card
takes each product's own `--card`.

Helpers (plain module `@hedgequarter/ui/src/auth-entry`, no React, no `next`):

| Export | |
|---|---|
| `authErrorKind(code)` | `"denied"` for `access_denied` / `AccessDenied`; `"unavailable"` for `unavailable`, `temporarily_unavailable`, `server_error`, `timeout`; `"failed"` for anything else (OIDC `login_required`, `interaction_required`, `account_selection_required`, …; the products' `state`, `exchange`, `token`, `oidc`, `session_ended`, `signin_failed`, `callback_failed`; Auth.js `Configuration`, `OAuthCallbackError`, `CredentialsSignin`, …; unknown); `null` when there is no code. Exact match. |
| `safeNextPath(value, fallback = "/", { blocked? })` | The "where to go after signing in" on this site, or `fallback`: one leading `/`, no `//`, `/\`, backslash, control character or scheme, ≤ 2048, checked again after URL normalisation and on the percent-decoded path (since 0.5.1; up to three decodings, so `/%2f%2fevil.com`, `/%6cogin` and double-encoded `/%252f%252fevil.com` give the fallback); never under `/api`, `/auth` or `/login` (`DEFAULT_BLOCKED_NEXT_PATHS`; going back to the sign-in routes would loop). Replaces each product's `safeLocalPath`. |
| `signedOutNotice(searchParams)` | `true` only for exactly one `signed_out=1` (`URLSearchParams`, query string or Next's `searchParams` object). |
| `SIGNED_OUT_PARAM`, `HQ_NOTICE_PARAM`, `HQ_NOTICE_SIGNED_OUT` | `"signed_out"`, `"hq_notice"`, `"signed_out"`. |

## Session watcher (since 0.6.0)

Plan `logins-homogeneos.md`, fase 3 (contract point 7). When a person
signs out anywhere, HQ Auth tells each product server to server
(back-channel logout) and the product treats that person's older sessions
as dead. A tab that is already open learns it through this watcher.

**What it does.** It asks the product's own check route:
- when the tab comes back (`visibilitychange` to visible, `focus`, `pageshow`);
- every 60 s while the tab is visible (no timer while hidden).

There is never more than one request at a time, and triggers less than
2 s apart make one request. The answers:
- **401:** `location.replace(entry + ?signed_out=1)`, once, and the
  watcher stops.
- **2xx:** nothing happens.
- **Anything else** (network error, 10 s timeout, 5xx, 429, 403, a
  redirect): nothing happens either. The person is never sent out on a
  doubt.

It never starts a sign-in, never follows a redirect (`redirect: "manual"`)
and never reads or writes a cookie. It does not ask on mount, because the
page was just rendered with a live session.

```tsx
// app/(signed-in)/layout.tsx (or the client shell that knows there is a user)
import { SessionWatch } from "@hedgequarter/ui"

<SessionWatch checkUrl="/api/auth/session" entryUrl="/" />
```

| Prop | |
|---|---|
| `checkUrl` | The product's check route, same origin. Through a proxy or rewrite is fine. |
| `entryUrl` | The product's entry. `signed_out=1` is added and its other query parameters are kept, so the entry shows «Has cerrado sesión» on HQ Auth's form (see `signedOutNotice`). |
| `intervalMs?` | Default 60 000. |
| `disabled?` | `true` while the page has no signed-in user. |
| `onResult?` | Called with `"alive" \| "signed_out" \| "unknown"` after each check (optional). |

`useSessionWatch(props)` does the same as a hook. Outside React, call
`startSessionWatch({ checkUrl, entryUrl, … })`; it returns `stop()`.
`onSignedOut(target)` replaces the default `location.replace`.

**The check route** answers the same way in every product. It only reads
the session (dead per contract point 6 = no session): it never refreshes
it, extends it, revalidates it with HQ Auth or sets a cookie.

| Session | Status | Body |
|---|---|---|
| Live | 200 | `{"session":"active"}` |
| None, expired or dead | 401 | `{"session":"none"}` |

Both answers carry `Content-Type: application/json` and
`Cache-Control: no-store`. In a Next route handler:

```ts
// app/api/auth/session/route.ts
import { sessionCheckResponse } from "@hedgequarter/ui/src/session-watch"

export const dynamic = "force-dynamic"
export async function GET() {
  return sessionCheckResponse(await hasLiveSession())
}
```

`sessionCheckPayload(alive)` gives `{ status, body }` for a framework
without `Response`. `SESSION_CHECK_HEADERS` gives the headers. A Python
backend sends the same status, body and headers. The plain module
`@hedgequarter/ui/src/session-watch` has no React and no `next`.

## Tests

`npm test` (Node's built-in runner, Node >= 22.18). The pure logic
(`product-menu-entries`, `preferences`, the boot script on a fake DOM)
needs no dependencies; the selector's tests (server render and clicks on
the fake browser) need
`npm install` (react, react-dom, radix-ui, lucide-react). `.tsx` sources are
compiled on the fly with the TypeScript compiler from devDependencies
(`test/support/`).

