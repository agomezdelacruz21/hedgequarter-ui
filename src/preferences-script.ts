/**
 * Boot script for <head>: paints the shared theme before the first paint
 * (no flash) and moves a product's old preference into the shared cookies
 * once. Plain text, so a server component can inline it:
 *
 *   <script dangerouslySetInnerHTML={{ __html: hqPreferencesScript({ legacyThemeKeys: ["ledger-theme"] }) }} />
 *
 * What it does, in order, every step guarded (blocked cookies or
 * localStorage never throw):
 *   1. Unless localStorage holds the mark `hq-prefs-migrated`: if there is
 *      no valid `hq_theme` and a legacy localStorage key holds
 *      "light"/"dark", writes `hq_theme` with it (one-off move); same for
 *      `hq_lang` from legacy localStorage keys, then legacy cookies. When
 *      every move stuck (or none was needed) it leaves the mark, so an old
 *      value never comes back even if the cookie disappears.
 *   2. Applies the theme: cookie (last copy) → the theme chosen on this page
 *      when cookies are blocked → moved legacy value (cookies blocked) → OS
 *      (`prefers-color-scheme: light` = light) → dark, as the `dark` class
 *      on <html> plus `color-scheme`.
 *   3. Re-applies it when the tab comes back (visibilitychange, focus,
 *      pageshow from the back/forward cache) and when the OS theme changes,
 *      so a change made in another product shows without reloading.
 *
 * On hedgequarter hosts a write first expires the host-only copy. Values are
 * checked exactly as they are. The script never renews a cookie (servers
 * do: `preferenceRenewalHeaders`). Legacy keys are not deleted (a rollback
 * of the product keeps working).
 *
 * Mirrors `preferences.ts` (same contract); `test/preferences-script.test.ts`
 * runs both against the same cases.
 */

import { languageCodes, type SupportedLanguages } from "./preferences"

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
const BODY = `var d=document,r=d.documentElement,T="hq_theme",L="hq_lang",M="hq-prefs-migrated",mt=null,st=null;
try{st=window.localStorage}catch(e){}
function tr(s){return s.replace(/^\\s+|\\s+$/g,"")}
function rc(n){var f=null;try{var p=d.cookie.split(";");for(var i=0;i<p.length;i++){var s=p[i],k=s.indexOf("=");if(k<0)continue;if(tr(s.slice(0,k))===n)f=tr(s.slice(k+1))}}catch(e){}return f}
function isT(v){return v==="light"||v==="dark"}
function isL(v){for(var i=0;i<o.l.length;i++)if(o.l[i]===v)return true;return false}
function wc(n,v){try{var h=String(location.hostname).toLowerCase(),sc=location.protocol==="https:"?"; Secure":"",sh=/^[a-z0-9.-]+$/.test(h)&&h.charAt(h.length-1)!=="."&&(h==="hedgequarter.com"||h.slice(-17)===".hedgequarter.com");if(sh)d.cookie=n+"=; Path=/; Max-Age=0; SameSite=Lax"+sc;d.cookie=n+"="+v+"; Path=/; Max-Age=31536000; SameSite=Lax"+(sh?"; Domain=.hedgequarter.com":"")+sc}catch(e){}return rc(n)===v}
function ls(keys,ok){for(var i=0;i<keys.length;i++){try{var v=st.getItem(keys[i]);if(typeof v==="string"&&v.length>1&&v.charAt(0)==='"'&&v.charAt(v.length-1)==='"')v=v.slice(1,-1);if(ok(v))return v}catch(e){}}return null}
function os(){try{return window.matchMedia("(prefers-color-scheme: light)").matches===true}catch(e){return false}}
function ch(){try{var c=window.__hqThemeChoice;return isT(c)?c:null}catch(e){return null}}
function ap(){var t=rc(T);if(!isT(t))t=ch();if(!isT(t))t=mt;if(!isT(t))t=os()?"light":"dark";try{if(t==="dark")r.classList.add("dark");else r.classList.remove("dark");r.style.colorScheme=t}catch(e){}}
var done=false;try{done=!!st&&st.getItem(M)==="1"}catch(e){}
if(!done&&(o.t.length||o.lk.length||o.lc.length)){var ok=true;
try{if(!isT(rc(T))){var ot=ls(o.t,isT);if(ot){mt=ot;if(!wc(T,ot))ok=false}}}catch(e){ok=false}
try{if(!isL(rc(L))){var ml=ls(o.lk,isL);for(var j=0;!ml&&j<o.lc.length;j++){var cv=rc(o.lc[j]);if(isL(cv))ml=cv}if(ml&&!wc(L,ml))ok=false}}catch(e){ok=false}
if(ok)try{st.setItem(M,"1")}catch(e){}}
ap();
try{d.addEventListener("visibilitychange",function(){if(d.visibilityState==="visible")ap()});window.addEventListener("focus",ap);window.addEventListener("pageshow",function(e){if(e&&e.persisted)ap()})}catch(e){}
try{var mq=window.matchMedia("(prefers-color-scheme: light)");if(mq.addEventListener)mq.addEventListener("change",ap);else if(mq.addListener)mq.addListener(ap)}catch(e){}`

function strings(list: readonly unknown[] | undefined): string[] {
  return (list ?? []).filter((v): v is string => typeof v === "string" && v.length > 0)
}

/** The boot script as text, ready for `<script dangerouslySetInnerHTML>`. */
export function hqPreferencesScript(options: HqPreferencesScriptOptions = {}): string {
  const supported = languageCodes(options.supported ?? null)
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
