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

Copied as is from the plan (§ 3). HQ Auth and the landing, which cannot
import this library, follow it by hand.

- `hq_theme`: `light` | `dark`. Absent or any other value: `light` if the OS
  asks for light (`prefers-color-scheme: light`); in any other case, `dark`.
- `hq_lang`: `es` | `en` (extendable list). Absent or any other value: the
  first supported language of `Accept-Language` / `navigator.languages`
  (matching the primary subtag: `es-AR` → `es`); if none, `en`.
- Attributes: `Path=/; Max-Age=31536000; SameSite=Lax`, `Secure` on https,
  no `HttpOnly`. `Domain=.hedgequarter.com` when the host is
  `hedgequarter.com` or one of its subdomains; on any other host
  (localhost, Vercel previews) no `Domain`. Careful: `evilhedgequarter.com`
  is not a subdomain — match `== "hedgequarter.com"` or
  `endswith(".hedgequarter.com")`.
- The theme is applied as the `dark` class on `<html>` plus a matching
  `color-scheme`, before the first paint.
- When a tab comes back (`visibilitychange` / `focus`) the cookie is re-read
  and applied, so a change made in another product shows without reloading.
- Values are exact and lower-case (`Dark`, `system`, `es-ES` are invalid).

### Adopting it in a Next product (App Router)

1. `globals.css` must have `@custom-variant dark (&:is(.dark *));` and its
   dark tokens under `.dark` (Tailwind v4). No `data-theme`, no next-themes.
2. Root layout (server component): read the cookies, render `<html>` with
   them, inline the boot script in `<head>` with the product's old keys.
3. Put `<PreferencesControls>` at the foot of the sidebar (and of any
   sign-in form) and `<PreferencesSync>` once per page.
4. Drop the product's own theme/language storage (localStorage keys,
   `locale` cookie writes, next-themes). The old value moves to the cookie
   once, by the script; the keys are not deleted (cleanup: fase 5).

```tsx
// app/layout.tsx (server)
import { cookies, headers } from "next/headers"
import { getServerPreferences } from "@hedgequarter/ui/src/preferences"
import { hqPreferencesScript } from "@hedgequarter/ui/src/preferences-script"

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

- `theme` from `getServerPreferences` is `null` when there is no valid
  cookie: only the browser knows the OS setting, so the script decides and
  `<html>` needs `suppressHydrationWarning`. Pass the same value as
  `initialTheme` to the selectors (until the browser knows, neither button
  is pressed).
- `lang` is the language to render. With next-intl, return it from
  `getRequestConfig` (`i18n/request.ts`) instead of reading `locale`.
  The script moves an old language to `hq_lang` on the first visit, but that
  first page was already rendered from `Accept-Language`; to avoid one page
  in the wrong language, the server can fall back to the old cookie while
  `hq_lang` is missing.
- Changing the language writes `hq_lang` and, by default, reloads the page
  (`onLanguageChange` to do something else — e.g. Grid and Trace, which
  translate on the client, can just switch). Sentinel also keeps
  `User.preferredLanguage` in its `onLanguageChange`.
- `<PreferencesSync>` re-applies the theme and calls `onLanguageChange` when
  `hq_lang` changed elsewhere. Without `onLanguageChange` it syncs only the
  theme (the boot script also does that by itself).
- Next 14 (Grid): import from `@hedgequarter/ui/src/preferences-controls`,
  `/src/preferences` and `/src/preferences-script`, not the barrel. Server
  code may import those two plain modules from any product.

### API

| Export | What it does |
|---|---|
| `hqPreferencesScript({ legacyThemeKeys?, legacyLangKeys?, legacyLangCookies?, supported? })` | Boot script text for `<head>`. Moves an old value to the cookie once; applies the theme; re-applies on tab return and OS change. Safe with blocked cookies/storage. |
| `getServerPreferences({ cookie, acceptLanguage, supported? })` | `{ theme: HqTheme \| null, lang, langFromCookie }` from request headers. |
| `resolveTheme({ cookie, prefersLight })`, `resolveLanguage({ cookie, accepted, supported? })` | The contract's fallbacks, pure. |
| `readThemeCookie(cookies)`, `readLangCookie(cookies, supported?)`, `readCookie`, `parseTheme`, `parseLang`, `parseAcceptLanguage`, `matchLanguage` | Read/validate. |
| `cookieDomainFor(host)`, `serializePreferenceCookie(name, value, { host, secure })` | The Domain rule and the full cookie string (also for `Set-Cookie`). |
| `setTheme(theme)`, `writeThemeCookie`, `writeLangCookie`, `applyTheme`, `getBrowserTheme`, `getBrowserLanguage`, `startPreferencesSync` | Browser helpers; never throw. |
| `<PreferencesControls lang initialTheme? variant="form"\|"sidebar" collapsed? languages? onLanguageChange? onThemeChange? />` | Both selectors, as in the mockup. |
| `<ThemeToggle>`, `<LanguageSelect value direction?="down"\|"up"\|"right" iconOnly?>` | The two pieces alone. |
| `<PreferencesSync lang onLanguageChange? />`, `usePreferencesSync`, `useHqTheme(initialTheme)` | Sync and the painted theme as React state. |
| `HQ_LANGUAGES` | `[{ code: "es", label: "Español" }, { code: "en", label: "English" }]`; pass `languages` / `supported` to change it. |

Accessible labels ship in es / en (`PREFERENCES_LABELS`), chosen by `lang`.

## Tests

`npm test` (Node's built-in runner, Node >= 22.18). The pure logic
(`product-menu-entries`, `preferences`, the boot script on a fake DOM)
needs no dependencies; the selector's server-render tests need
`npm install` (react, react-dom, radix-ui, lucide-react). `.tsx` sources are
compiled on the fly with the TypeScript compiler from devDependencies
(`test/support/`).

