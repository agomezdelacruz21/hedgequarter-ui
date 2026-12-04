// Product entry helpers (plan `logins-homogeneos.md`, fase 2): plain
// functions, no React and no `next`, usable in a page, a route handler or a
// proxy. Each product's entry, without a local session, starts the sign-in
// flow against HQ Auth straight away; only when it comes back with an error
// (or HQ Auth does not answer) does the product paint `AuthErrorScreen`.

/** What went wrong, as the error screen tells it. */
export type AuthErrorKind = "failed" | "unavailable" | "denied"

export const AUTH_ERROR_KINDS: readonly AuthErrorKind[] = ["failed", "unavailable", "denied"]

/**
 * Codes that mean "this account may not open this product": OIDC
 * `access_denied` (HQ Auth: no product access in any fund) and Auth.js
 * `AccessDenied` (its `signIn` callback said no).
 */
const DENIED = new Set(["access_denied", "AccessDenied"])

/**
 * Codes that mean "the sign-in service did not answer": the products' own
 * `unavailable` (HQ Auth down or too slow), OIDC `temporarily_unavailable`
 * and `server_error`, and a `timeout`.
 */
const UNAVAILABLE = new Set(["unavailable", "temporarily_unavailable", "server_error", "timeout"])

/**
 * The error screen's variant for an `?error=` code. `null` for no code
 * (nothing to show). Everything else is `failed`, known or not: OIDC
 * `login_required`, `interaction_required`, `account_selection_required`,
 * `consent_required`, `invalid_request`, `invalid_target`; the products'
 * own `signin_failed`, `callback_failed`, `state`, `exchange`, `token`,
 * `oidc`, `session_ended`, `failed`; Auth.js `Configuration`,
 * `Verification`, `Signin`, `OAuthSignin`, `OAuthCallback`,
 * `OAuthCallbackError`, `Callback`, `CallbackRouteError`,
 * `CredentialsSignin`, `SessionRequired`, `Default`; any unknown code.
 * Codes are compared exactly (case matters: Auth.js uses PascalCase).
 */
export function authErrorKind(code: unknown): AuthErrorKind | null {
  const c = firstString(code)
  if (c === null || c.trim() === "") return null
  const v = c.trim()
  if (DENIED.has(v)) return "denied"
  if (UNAVAILABLE.has(v)) return "unavailable"
  return "failed"
}

/**
 * Paths a product must never return to after signing in: the API, its own
 * sign-in routes (going back there would start the flow again — a loop)
 * and its old login pages. Compared by path segment: `/api` and `/api/x`
 * are blocked, `/apis` is not.
 */
export const DEFAULT_BLOCKED_NEXT_PATHS: readonly string[] = ["/api", "/auth", "/login"]

/**
 * A safe "where to go after signing in" on this site, or `fallback`.
 *
 * `next` / `callbackUrl` come from the query string, so anyone can write a
 * link that sets them. Only a plain path on this origin survives: it must
 * start with exactly one `/`; no `//` or `/\` (browsers read both as
 * another host), no backslash or control character anywhere, no scheme,
 * at most 2048 characters. The path is also checked after URL
 * normalisation (`/.//evil.com` and `/%2e//evil.com` become `//evil.com`),
 * and paths under `blocked` (default `DEFAULT_BLOCKED_NEXT_PATHS`) give
 * the fallback. All of it is checked again on the percent-decoded path
 * (since 0.5.1: `/%2f%2fevil.com`, `/%5cevil.com`, `/%6cogin`,
 * `/%61pi/auth/login` give the fallback), decoding up to three times, so
 * double encoding (`/%252f%252fevil.com`) is refused as well. Query and fragment are kept. An array (a repeated query
 * parameter) uses its first value.
 */
export function safeNextPath(
  value: unknown,
  fallback = "/",
  options: { blocked?: readonly string[] } = {}
): string {
  const raw = firstString(value)
  if (raw === null) return fallback
  const v = raw.trim()
  if (v === "" || v.length > 2048) return fallback
  if (!v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return fallback
  // Control characters are dropped by URL parsers ("/\t/evil.com" → "//evil.com");
  // a backslash reads as a slash. A real path needs neither.
  if (UNSAFE_CHARS.test(v)) return fallback
  const blocked = options.blocked ?? DEFAULT_BLOCKED_NEXT_PATHS
  const parsed = parseLocal(v)
  if (parsed === null || !pathIsSafe(parsed.pathname, blocked)) return fallback
  // The same rules on the decoded path: "/%2f%2fevil.com", "/%5cevil.com",
  // "/%6cogin" or "/%61pi/x" must not slip past them just because they
  // are percent-encoded (a server or proxy may decode before routing).
  // Decoded again while it keeps changing (at most 3 times), so a
  // double-encoded "/%252f%252fevil.com" is refused too.
  let encoded = parsed.pathname
  for (let i = 0; i < MAX_DECODE_PASSES; i++) {
    const decoded = decodePercentOnce(encoded)
    if (decoded === encoded) break
    if (!decoded.startsWith("/") || decoded.startsWith("//") || UNSAFE_CHARS.test(decoded)) return fallback
    const again = parseLocal(decoded)
    if (again === null || !pathIsSafe(again.pathname, blocked)) return fallback
    encoded = decoded
  }
  const out = `${parsed.pathname}${parsed.search}${parsed.hash}`
  if (out.startsWith("//") || UNSAFE_CHARS.test(out)) return fallback
  return out
}

const LOCAL_BASE = "https://local.invalid"
const UNSAFE_CHARS = /[\u0000-\u001f\u007f\\]/
const MAX_DECODE_PASSES = 3

/** `value` resolved against a dummy origin, or null if it leaves it. */
function parseLocal(value: string): URL | null {
  let parsed: URL
  try {
    parsed = new URL(value, LOCAL_BASE)
  } catch {
    return null
  }
  return parsed.origin === LOCAL_BASE ? parsed : null
}

/** No leading `//`, backslash or control character; not under `blocked`. */
function pathIsSafe(pathname: string, blocked: readonly string[]): boolean {
  if (pathname.startsWith("//") || UNSAFE_CHARS.test(pathname)) return false
  const path = pathname.replace(/\/+$/, "") || "/"
  for (const b of blocked) {
    const p = b.replace(/\/+$/, "")
    if (p && (path === p || path.startsWith(p + "/"))) return false
  }
  return true
}

/**
 * One pass of `%xx` decoding, byte by byte (each byte becomes the char of
 * the same code). Never throws: an invalid sequence ("%zz", a lone "%" or
 * half a UTF-8 character) stays as it is. Only used to check the path, so
 * non-ASCII bytes need not become real characters.
 */
function decodePercentOnce(value: string): string {
  return value.replace(/%([0-9a-fA-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
}

/** Query parameter the product's entry receives after sign-out. */
export const SIGNED_OUT_PARAM = "signed_out"

/** What the product forwards to HQ Auth's `/auth/authorize` when it is true. */
export const HQ_NOTICE_PARAM = "hq_notice"
export const HQ_NOTICE_SIGNED_OUT = "signed_out"

/**
 * True only when the entry was opened with `signed_out=1`, exactly once and
 * exactly `1`: the product then adds `hq_notice=signed_out` to the
 * `/auth/authorize` request, and HQ Auth shows «Has cerrado sesión» above
 * the form. Accepts `URLSearchParams`, a query string (`"?signed_out=1"`)
 * or Next's `searchParams` object (`{ signed_out: "1" }`; an array — the
 * parameter repeated — is not `1`).
 */
export function signedOutNotice(
  searchParams: URLSearchParams | string | Record<string, string | string[] | undefined> | null | undefined
): boolean {
  try {
    if (searchParams == null) return false
    if (typeof searchParams === "string" || searchParams instanceof URLSearchParams) {
      const all = new URLSearchParams(searchParams).getAll(SIGNED_OUT_PARAM)
      return all.length === 1 && all[0] === "1"
    }
    if (typeof searchParams === "object") return searchParams[SIGNED_OUT_PARAM] === "1"
  } catch {
    // ignore
  }
  return false
}

function firstString(value: unknown): string | null {
  const v = Array.isArray(value) ? value[0] : value
  return typeof v === "string" ? v : null
}
