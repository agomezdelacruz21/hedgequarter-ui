/**
 * Boot script for <head>: paints the shared theme before the first paint
 * (no flash) and moves a product's old preference into the shared cookies
 * once. Plain text, so a server component can inline it:
 *
 *   <script dangerouslySetInnerHTML={{ __html: hqPreferencesScript({ legacyThemeKeys: ["ledger-theme"] }) }} />
 *
 * What it does, in order, every step guarded (blocked cookies or
 * localStorage never throw):
 *   1. If there is no valid `hq_theme` and a legacy localStorage key holds
 *      "light"/"dark", writes `hq_theme` with it (one-off move).
 *   2. Same for `hq_lang` from legacy localStorage keys, then legacy cookies.
 *   3. Applies the theme: cookie → moved legacy value (only if cookies are
 *      blocked) → OS (`prefers-color-scheme: light` = light) → dark, as the
 *      `dark` class on <html> plus `color-scheme`.
 *   4. Re-applies it when the tab comes back (visibilitychange / focus) and
 *      when the OS theme changes, so a change made in another product shows
 *      without reloading.
 *
 * Legacy keys are not deleted (a rollback of the product keeps working);
 * once the cookie exists they are never read again.
 *
 * Mirrors `preferences.ts` (same contract); `test/preferences-script.test.ts`
 * runs both against the same cases.
 */

import { HQ_LANGUAGE_CODES, type SupportedLanguages } from "./preferences"

export interface HqPreferencesScriptOptions {
  /** Old localStorage keys holding "light" / "dark", e.g. ["ledger-theme"]. */
  legacyThemeKeys?: readonly string[]
  /** Old localStorage keys holding a language code, e.g. ["grid-lang"]. */
  legacyLangKeys?: readonly string[]
  /** Old cookies holding a language code, e.g. ["locale"] (next-intl). */
  legacyLangCookies?: readonly string[]
  /** Supported languages; default es, en. */
  supported?: SupportedLanguages
}

// ES5 on purpose: runs before any bundle, in every browser.
const BODY = `var d=document,r=d.documentElement,T="hq_theme",L="hq_lang",mt=null;
function rc(n){try{var p=d.cookie.split(";");for(var i=0;i<p.length;i++){var s=p[i],k=s.indexOf("=");if(k<0)continue;if(s.slice(0,k).replace(/^\\s+|\\s+$/g,"")!==n)continue;var v=s.slice(k+1).replace(/^\\s+|\\s+$/g,"");if(v.length>1&&v.charAt(0)==='"'&&v.charAt(v.length-1)==='"')v=v.slice(1,-1);try{v=decodeURIComponent(v)}catch(e){}return v}}catch(e){}return null}
function isT(v){return v==="light"||v==="dark"}
function isL(v){for(var i=0;i<o.l.length;i++)if(o.l[i]===v)return true;return false}
function wc(n,v){try{var h=String(location.hostname).toLowerCase().replace(/\\.$/,""),c=n+"="+encodeURIComponent(v)+"; Path=/; Max-Age=31536000; SameSite=Lax";if(h==="hedgequarter.com"||h.slice(-17)===".hedgequarter.com")c+="; Domain=.hedgequarter.com";if(location.protocol==="https:")c+="; Secure";d.cookie=c}catch(e){}}
function ls(keys,ok){for(var i=0;i<keys.length;i++){try{var v=window.localStorage.getItem(keys[i]);if(typeof v==="string"&&v.length>1&&v.charAt(0)==='"'&&v.charAt(v.length-1)==='"')v=v.slice(1,-1);if(ok(v))return v}catch(e){}}return null}
function os(){try{return window.matchMedia("(prefers-color-scheme: light)").matches===true}catch(e){return false}}
function ap(){var t=rc(T);if(!isT(t))t=mt;if(!isT(t))t=os()?"light":"dark";try{if(t==="dark")r.classList.add("dark");else r.classList.remove("dark");r.style.colorScheme=t}catch(e){}}
try{if(!isT(rc(T))){mt=ls(o.t,isT);if(mt)wc(T,mt)}}catch(e){}
try{if(!isL(rc(L))){var ml=ls(o.lk,isL);for(var j=0;!ml&&j<o.lc.length;j++){var cv=rc(o.lc[j]);if(isL(cv))ml=cv}if(ml)wc(L,ml)}}catch(e){}
ap();
try{d.addEventListener("visibilitychange",function(){if(d.visibilityState==="visible")ap()});window.addEventListener("focus",ap)}catch(e){}
try{var mq=window.matchMedia("(prefers-color-scheme: light)");if(mq.addEventListener)mq.addEventListener("change",ap);else if(mq.addListener)mq.addListener(ap)}catch(e){}`

function strings(list: readonly unknown[] | undefined): string[] {
  return (list ?? []).filter((v): v is string => typeof v === "string" && v.length > 0)
}

/** The boot script as text, ready for `<script dangerouslySetInnerHTML>`. */
export function hqPreferencesScript(options: HqPreferencesScriptOptions = {}): string {
  const supported = options.supported
    ? (options.supported as readonly (string | { code: string })[]).map((l) => (typeof l === "string" ? l : l.code))
    : HQ_LANGUAGE_CODES
  const config = {
    t: strings(options.legacyThemeKeys),
    lk: strings(options.legacyLangKeys),
    lc: strings(options.legacyLangCookies),
    l: strings(supported),
  }
  // `<` escaped so no value can close the <script> element.
  const json = JSON.stringify(config)
    .replace(/</g, "\\u003c")
    .split(String.fromCharCode(0x2028)).join("\\u2028")
    .split(String.fromCharCode(0x2029)).join("\\u2029")
  return `(function(o){${BODY}})(${json});`
}
