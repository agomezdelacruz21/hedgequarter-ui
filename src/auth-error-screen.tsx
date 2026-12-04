// The one screen a product keeps of its own after fase 2 of
// `logins-homogeneos.md`: shown when the sign-in comes back with an error
// or HQ Auth does not answer. Mockup `logins-homogeneos.html`, screen 5.
//
// A server component (no "use client"): only the theme / language
// selector inside it runs on the client. It NEVER redirects or retries on
// its own — that is what keeps a failing sign-in from looping. «Reintentar»
// is a plain link.
import * as React from "react"

import { AUTH_ERROR_KINDS, type AuthErrorKind } from "./auth-entry"
import { PreferencesControls } from "./preferences-controls"
import type { HqLanguage, HqTheme } from "./preferences"
import { safeHref } from "./product-menu-entries"
import { cn } from "./utils"

export interface AuthErrorCopy {
  title: string
  text: string
}

export interface AuthErrorLabels {
  failed: AuthErrorCopy
  unavailable: AuthErrorCopy
  /** `{p}` = product name. */
  denied: AuthErrorCopy
  code: string
  retry: string
  otherAccount: string
  allPlatforms: string
  footer: string
}

/** Texts of the error screen, in es / en. */
export const AUTH_ERROR_LABELS: Record<"es" | "en", AuthErrorLabels> = {
  es: {
    failed: {
      title: "No hemos podido iniciar la sesión",
      text: "Ha fallado la conexión con tu cuenta de hedgequarter. Vuelve a intentarlo.",
    },
    unavailable: {
      title: "El servicio de entrada no responde",
      text: "No hay respuesta de hedgequarter. Vuelve a intentarlo en unos minutos.",
    },
    denied: {
      title: "No tienes acceso a {p}",
      text: "Esta cuenta no puede entrar en {p}. Si debería, pídeselo al administrador de tu fondo.",
    },
    code: "Código",
    retry: "Reintentar",
    otherAccount: "Entrar con otra cuenta",
    allPlatforms: "Todas las plataformas",
    footer: "Infraestructura para la gestión de fondos",
  },
  en: {
    failed: {
      title: "We couldn't sign you in",
      text: "The connection to your hedgequarter. account failed. Try again.",
    },
    unavailable: {
      title: "The sign-in service is not responding",
      text: "No answer from hedgequarter. Try again in a few minutes.",
    },
    denied: {
      title: "You don't have access to {p}",
      text: "This account cannot open {p}. If it should, ask your fund's administrator.",
    },
    code: "Code",
    retry: "Try again",
    otherAccount: "Use another account",
    allPlatforms: "All platforms",
    footer: "Infrastructure for fund management",
  },
}

/**
 * Error codes are shown for support only, and only when they look like a
 * code (letters, digits, `_ . : -`, at most 64): a link can put any text
 * in `?error=`, and free text on the product's own domain would read as a
 * message from us.
 */
export function displayableErrorCode(code: unknown): string | null {
  return typeof code === "string" && /^[A-Za-z0-9_.:-]{1,64}$/.test(code) ? code : null
}

export interface AuthErrorScreenProps {
  /** Product name as shown: "Ledger", "Grid", "Trace", "Sentinel", "Admin". */
  product: string
  /** Language of the texts: "es" or "en" (anything else → "en"). */
  lang: string
  /** Theme the server knows from `hq_theme` (`null` / absent: the browser decides). */
  initialTheme?: HqTheme | null
  kind: AuthErrorKind
  /** The `?error=` code, shown in mono for support (see `displayableErrorCode`). */
  code?: string | null
  /** Where «Reintentar» goes: the product's entry (e.g. `/auth/launch?next=…`). */
  retryHref: string
  /** Optional second link under the button (meant for `denied`). */
  secondaryHref?: string | null
  /** Its text: "other-account" (default) or "platforms". */
  secondary?: "other-account" | "platforms"
  /** Languages offered by the selector (default Español, English). */
  languages?: readonly HqLanguage[]
  /** Instead of reloading after a language change (see `PreferencesControls`).
   *  A function: only when the screen is rendered from a client component. */
  onLanguageChange?: (lang: string) => void
  className?: string
}

export function AuthErrorScreen({
  product,
  lang,
  initialTheme,
  kind,
  code,
  retryHref,
  secondaryHref,
  secondary = "other-account",
  languages,
  onLanguageChange,
  className,
}: AuthErrorScreenProps) {
  const l = AUTH_ERROR_LABELS[lang === "es" ? "es" : "en"]
  const shownKind: AuthErrorKind = AUTH_ERROR_KINDS.includes(kind) ? kind : "failed"
  const copy = l[shownKind]
  const fill = (s: string) => s.split("{p}").join(product)
  const retry = safeHref(retryHref) ?? "/"
  const second = secondaryHref ? safeHref(secondaryHref) : null
  const shownCode = displayableErrorCode(code)

  return (
    <main
      data-hq-auth-error={shownKind}
      className={cn(
        "flex min-h-svh flex-col items-center justify-center bg-background p-6 text-foreground",
        className
      )}
    >
      <div className="w-full max-w-[400px]">
        <div className="mb-10 text-center">
          <p className="text-[28px] leading-none font-semibold tracking-[-0.02em]">
            {product}
            <span aria-hidden="true" className="ml-px text-[1.15em] leading-[0] font-bold text-sidebar-primary">
              .
            </span>
          </p>
          <p className="mt-2 text-[11px] font-medium tracking-[0.03em] opacity-45">by hedgequarter</p>
        </div>

        <section aria-labelledby="hq-auth-error-title" className="border border-border bg-card px-6 py-7 text-card-foreground sm:p-8">
          <h1 id="hq-auth-error-title" className="mb-2 text-lg leading-[normal] font-medium tracking-[-0.01em]">
            {fill(copy.title)}
          </h1>
          <p className="mb-6 text-sm leading-normal text-muted-foreground">{fill(copy.text)}</p>
          {shownCode && (
            <p className="mb-4 font-mono text-xs tracking-[0.02em] break-all text-muted-foreground/70">
              {l.code}: {shownCode}
            </p>
          )}
          <a
            href={retry}
            className="mt-2 block w-full bg-primary py-3 text-center text-sm leading-[normal] font-medium text-primary-foreground no-underline hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
          >
            {l.retry}
          </a>
          {second && (
            <div className="mt-5 text-center">
              <a
                href={second}
                className="text-[13px] text-muted-foreground no-underline hover:text-sidebar-primary focus-visible:text-sidebar-primary focus-visible:outline-none"
              >
                {secondary === "platforms" ? l.allPlatforms : l.otherAccount}
              </a>
            </div>
          )}
        </section>

        <PreferencesControls
          lang={lang}
          initialTheme={initialTheme}
          languages={languages}
          onLanguageChange={onLanguageChange}
        />
        <p className="mt-4 text-center text-[11px] text-muted-foreground/50">{l.footer}</p>
      </div>
    </main>
  )
}
