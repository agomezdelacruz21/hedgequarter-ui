// Product entry helpers (fase 2b): error code → screen variant, the safe
// "next" path, and the signed-out notice. Pure, no dependencies.
//   npm test
import { test } from "node:test"
import assert from "node:assert/strict"

import { authErrorKind, safeNextPath, signedOutNotice } from "../src/auth-entry.ts"

test("authErrorKind: denied, unavailable, and everything else failed", () => {
  for (const c of ["access_denied", "AccessDenied"]) assert.equal(authErrorKind(c), "denied", c)
  for (const c of ["unavailable", "temporarily_unavailable", "server_error", "timeout"]) assert.equal(authErrorKind(c), "unavailable", c)
  const failed = [
    // OIDC (HQ Auth)
    "login_required", "interaction_required", "account_selection_required", "consent_required", "invalid_request", "invalid_target",
    // the products' own (Admin, Trace, Grid, Ledger/Sentinel launch)
    "signin_failed", "callback_failed", "state", "exchange", "token", "oidc", "session_ended", "failed",
    // Auth.js v5 (Ledger, Sentinel): error page and sign-in page params
    "Configuration", "Verification", "Signin", "OAuthSignin", "OAuthCallback", "OAuthCallbackError", "OAuthCreateAccount",
    "Callback", "CallbackRouteError", "OAuthAccountNotLinked", "CredentialsSignin", "SessionRequired", "Default",
    // unknown, wrong case, hostile
    "whatever", "ACCESS_DENIED", "accessdenied", "Unavailable", "<script>alert(1)</script>",
  ]
  for (const c of failed) assert.equal(authErrorKind(c), "failed", c)
})

test("authErrorKind: no code → null; arrays use the first value; spaces trimmed", () => {
  for (const c of [null, undefined, "", "   ", 42, {}, []]) assert.equal(authErrorKind(c), null, String(c))
  assert.equal(authErrorKind(["access_denied", "x"]), "denied")
  assert.equal(authErrorKind(" unavailable "), "unavailable")
})

test("safeNextPath: plain paths survive, with query and fragment", () => {
  assert.equal(safeNextPath("/ok?x=1"), "/ok?x=1")
  assert.equal(safeNextPath("/ledgers/7/ratios?w=12M#excl"), "/ledgers/7/ratios?w=12M#excl")
  assert.equal(safeNextPath("/"), "/")
  assert.equal(safeNextPath("  /dashboard  "), "/dashboard")
  assert.equal(safeNextPath("/a/../b"), "/b", "normalised")
  assert.equal(safeNextPath("/apis"), "/apis", "only the /api segment is blocked")
  assert.equal(safeNextPath(["/first", "/second"]), "/first")
})

test("safeNextPath: other hosts, schemes and tricks give the fallback", () => {
  const traps = [
    "//evil.com", "/\\evil.com", "\\\\evil.com", "https://evil.com", "http://evil.com/x", "javascript:alert(1)",
    "evil.com", "ok", "", "   ", "/\t/evil.com", "/\n/evil.com", "/ok\u0000", "/a\\b", "/.//evil.com", "/%2e//evil.com",
    "///evil.com", "/" + "a".repeat(2048),
  ]
  for (const t of traps) assert.equal(safeNextPath(t, "/home"), "/home", JSON.stringify(t))
  for (const v of [null, undefined, 7, {}, []]) assert.equal(safeNextPath(v, "/home"), "/home")
  assert.equal(safeNextPath("//evil.com"), "/", "default fallback")
})

test("safeNextPath: never back to the API or the sign-in routes (a loop); configurable", () => {
  for (const p of ["/api", "/api/x", "/api/auth/callback", "/auth", "/auth/launch", "/auth/launch?next=/x", "/login", "/login/", "/auth/login"]) {
    assert.equal(safeNextPath(p, "/home"), "/home", p)
  }
  assert.equal(safeNextPath("/login", "/home", { blocked: ["/api"] }), "/login")
  assert.equal(safeNextPath("/portal/x", "/home", { blocked: ["/portal/"] }), "/home")
  assert.equal(safeNextPath("/auth/launch", "/home", { blocked: [] }), "/auth/launch")
})

test("safeNextPath: percent-encoded tricks are checked decoded too (0.5.1)", () => {
  const traps = [
    "/%2f%2fevil.com", "/%2F%2Fevil.com", "/%5cevil.com", "/%5Cevil.com", "/%6cogin", "/%61pi/auth/login",
    "/%61uth/launch", "/x/..%2f%2fevil.com", "/%0a/evil.com", "/%00",
    // Double (and triple) encoding is refused as well, not passed on as a "harmless" local path.
    "/%252f%252fevil.com", "/%255cevil.com", "/%256cogin", "/%25252f%25252fevil.com",
  ]
  for (const t of traps) assert.equal(safeNextPath(t, "/home"), "/home", t)
})

test("safeNextPath: ordinary encoded paths still survive, untouched", () => {
  assert.equal(safeNextPath("/reports/caf%C3%A9"), "/reports/caf%C3%A9")
  assert.equal(safeNextPath("/search/a%20b?q=%2f%2fx"), "/search/a%20b?q=%2f%2fx", "the query is not the path")
  assert.equal(safeNextPath("/files/a%2Fb"), "/files/a%2Fb", "an encoded slash inside the path is fine")
  assert.equal(safeNextPath("/x/%zz/%"), "/x/%zz/%", "invalid sequences do not throw")
  assert.equal(safeNextPath("/x/%C3"), "/x/%C3", "half a UTF-8 character does not throw")
  assert.equal(safeNextPath("/%6cogin", "/home", { blocked: [] }), "/%6cogin", "blocked list still configurable")
})

test("signedOutNotice: true only for exactly signed_out=1", () => {
  assert.equal(signedOutNotice(new URLSearchParams("signed_out=1")), true)
  assert.equal(signedOutNotice("?signed_out=1&next=/x"), true)
  assert.equal(signedOutNotice({ signed_out: "1" }), true)
  for (const v of ["signed_out=true", "signed_out=01", "signed_out= 1", "signed_out=", "signed_out=1&signed_out=1", "signedout=1", "", "?x=1"]) {
    assert.equal(signedOutNotice(new URLSearchParams(v)), false, v)
    assert.equal(signedOutNotice(v), false, v)
  }
  assert.equal(signedOutNotice({ signed_out: ["1", "1"] }), false)
  assert.equal(signedOutNotice({ signed_out: "yes" }), false)
  assert.equal(signedOutNotice({}), false)
  assert.equal(signedOutNotice(null), false)
  assert.equal(signedOutNotice(undefined), false)
})
