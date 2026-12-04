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
2. Root layout (server component): read the cookies, render `<html>` with
   them, inline the boot script in `<head>` with the product's old keys.
3. Proxy / middleware: renew the valid cookies on document navigations
   (`preferenceRenewalHeaders`).
4. Put `<PreferencesControls>` at the foot of the sidebar (and of any
   sign-in form) and `<PreferencesSync>` once per page.
5. Drop the product's own theme/language storage (localStorage keys,
   `locale` cookie writes, next-themes). The old value moves to the cookie
   once, by the script, which then leaves the mark `hq-prefs-migrated` in
   localStorage; the old keys are not deleted (cleanup: fase 5).

```tsx
// app/layout.tsx (server)
import { cookies, headers } from "next/headers"
import { getServerPreferences, hqPreferencesScript } from "@hedgequarter/ui"

const bootScript = hqPreferencesScript({
  legacyThemeKeys: ["ledger-theme"],   // old localStorage key(s) of THIS product
  legacyLangCookies: ["locale"],       // or legacyLangKeys: ["grid-lang"]
})

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { theme, lang } = getServerPreferences({
    cookie: (await cookies()).toString(),
    acceptLanguage: (await headers()).get("accept-language"),
  })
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
// middleware.ts (or the product's proxy): renew hq_theme / hq_lang for a year
import { NextResponse, type NextRequest } from "next/server"
import { preferenceRenewalHeaders } from "@hedgequarter/ui/src/preferences" // plain module: no React in the middleware bundle

export function middleware(request: NextRequest) {
  const response = NextResponse.next()
  const dest = request.headers.get("sec-fetch-dest")
  const isDocument =
    request.method === "GET" &&
    !request.nextUrl.pathname.startsWith("/api") &&
    (dest ? dest === "document" : (request.headers.get("accept") ?? "").includes("text/html"))
  if (isDocument) {
    for (const header of preferenceRenewalHeaders({
      cookie: request.headers.get("cookie"),
      host: request.nextUrl.hostname,
      secure: request.nextUrl.protocol === "https:",
    })) response.headers.append("Set-Cookie", header)
  }
  return response
}
```

- **Renewal, only on document navigations** (not `/api`, not `_next`
  assets, not prefetches of data): Safari keeps cookies written from
  JavaScript for 7 days; the server's `Set-Cookie` gives them a year again.
  It renews only valid cookies, with the same value; nothing when there is
  none. With two copies on a hedgequarter host it also expires the
  host-only one. If the product already builds its own response in the
  middleware (redirects, rewrites), append the headers to that response.
  The browser never renews on its own.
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
  instead of reloading, and call `applyLang(lang)` to keep `<html lang>`
  right.
- `<PreferencesSync>` re-applies the theme and calls `onLanguageChange` when
  `hq_lang` changed elsewhere (`visibilitychange`, `focus`, `pageshow` from
  the back/forward cache; one return acts once). It reports each value once
  per tab (remembered in sessionStorage) and never without `lang`. Without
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
| `getServerPreferences({ cookie, acceptLanguage, supported? })` | `{ theme: HqTheme \| null, lang, langFromCookie }` from request headers. |
| `resolveTheme({ cookie, prefersLight })`, `resolveLanguage({ cookie, accepted, supported? })` | The contract's fallbacks, pure. |
| `readThemeCookie(cookies)`, `readLangCookie(cookies, supported?)`, `readCookie` (last copy, raw), `countCookie`, `parseTheme`, `parseLang`, `parseAcceptLanguage`, `matchLanguage`, `languageCodes` | Read/validate. |
| `preferenceRenewalHeaders({ cookie, host, secure, supported? })` | `Set-Cookie` values that renew the valid `hq_theme` / `hq_lang` of a request (middleware, document navigations only). |
| `cookieDomainFor(host)`, `serializePreferenceCookie(name, value, { host, secure })`, `expireHostOnlyCookie(name, { secure })` | The Domain rule and the full cookie strings (also for `Set-Cookie`). |
| `setTheme(theme)`, `writeThemeCookie`, `writeLangCookie`, `applyTheme`, `applyLang`, `getBrowserTheme`, `getBrowserLanguage`, `startPreferencesSync` | Browser helpers; never throw. `setTheme` and the writers return whether the cookie stuck. |
| `chooseTheme(theme, onThemeChange?)`, `chooseLanguage(lang, { current, languages, onLanguageChange })` | What the selector's clicks do, for hosts with their own UI. |
| `<PreferencesControls lang initialTheme? variant="form"\|"sidebar" collapsed? languages? onLanguageChange? onThemeChange? />` | Both selectors, as in the mockup. |
| `<ThemeToggle>`, `<LanguageSelect value direction?="down"\|"up"\|"right" iconOnly?>` | The two pieces alone. |
| `<PreferencesSync lang onLanguageChange? />`, `usePreferencesSync`, `useHqTheme(initialTheme)` | Sync and the painted theme as React state. |
| `HQ_LANGUAGES` | `[{ code: "es", label: "Español" }, { code: "en", label: "English" }]`; pass `languages` / `supported` to change it. |

Accessible labels ship in es / en (`PREFERENCES_LABELS`, in the plain
module), chosen by `lang`. `HQ_MIGRATED_KEY` = `"hq-prefs-migrated"`.

## Tests

`npm test` (Node's built-in runner, Node >= 22.18). The pure logic
(`product-menu-entries`, `preferences`, the boot script on a fake DOM)
needs no dependencies; the selector's tests (server render and clicks on
the fake browser) need
`npm install` (react, react-dom, radix-ui, lucide-react). `.tsx` sources are
compiled on the fly with the TypeScript compiler from devDependencies
(`test/support/`).

