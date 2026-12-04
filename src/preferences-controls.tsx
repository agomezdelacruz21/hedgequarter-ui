"use client"

import * as React from "react"
import { Select as SelectPrimitive } from "radix-ui"

import { cn } from "./utils"
import { ChevronDownIcon, DarkModeIcon, LanguageIcon, LightModeIcon, SelectedIcon } from "./icons"
import {
  HQ_LANGUAGES,
  PREFERENCES_LABELS,
  forgetLanguageNotice,
  getAppliedTheme,
  setTheme,
  startPreferencesSync,
  writeLangCookie,
  type HqLanguage,
  type HqTheme,
  type PreferencesLabels,
} from "./preferences"

/**
 * The shared theme / language selector (mockup `logins-homogeneos.html`,
 * approved 4-dic-2026): theme as two buttons, sun and moon; language as a
 * drop-down with a globe and the current language. The same piece goes at
 * the foot of the sign-in forms and at the foot of every product sidebar
 * (there the list opens upwards).
 *
 * Writes the shared cookies (`preferences.ts`); the theme is painted by the
 * `dark` class on <html>, which the boot script set before the first paint.
 */

function labelsFor(lang: string | undefined, overrides?: Partial<PreferencesLabels>): PreferencesLabels {
  return { ...(lang === "es" ? PREFERENCES_LABELS.es : PREFERENCES_LABELS.en), ...overrides }
}

export type PreferencesVariant = "form" | "sidebar"

/**
 * What a click on a theme button does: store and paint the theme (it holds
 * for this page even if cookies are blocked), then tell the host.
 */
export function chooseTheme(theme: HqTheme, onThemeChange?: (theme: HqTheme) => void): void {
  setTheme(theme)
  onThemeChange?.(theme)
}

/**
 * What picking a language does: write `hq_lang`; only if it stuck, tell the
 * host (`onLanguageChange`) or, without one, reload the page. Returns
 * whether it was stored. Nothing happens for the current language.
 */
export function chooseLanguage(
  next: string,
  options: { current?: string; languages?: readonly HqLanguage[]; onLanguageChange?: (lang: string) => void } = {}
): boolean {
  if (next === options.current) return false
  if (!writeLangCookie(next, options.languages ?? HQ_LANGUAGES)) return false
  forgetLanguageNotice() // the next change made in another product must be reported again
  if (options.onLanguageChange) options.onLanguageChange(next)
  else if (typeof window !== "undefined") window.location.reload()
  return true
}

// ── Theme ───────────────────────────────────────────────────────────────

function subscribeToTheme(onChange: () => void): () => void {
  if (typeof MutationObserver === "undefined" || typeof document === "undefined") return () => {}
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
  return () => observer.disconnect()
}

/**
 * The theme painted on <html>, kept in sync with every change (this tab's
 * selectors, the boot script, `startPreferencesSync`). During server render
 * and hydration it is `initialTheme` (what the server read from the cookie;
 * null = unknown), so the markup always matches.
 */
export function useHqTheme(initialTheme: HqTheme | null = null): HqTheme | null {
  return React.useSyncExternalStore(subscribeToTheme, () => getAppliedTheme(), () => initialTheme)
}

export interface ThemeToggleProps {
  /** Language of the accessible labels ("es" or anything else = "en"). */
  lang?: string
  /** Theme the server read from `hq_theme`; null/omitted when unknown. */
  initialTheme?: HqTheme | null
  variant?: PreferencesVariant
  /** Stack the two buttons (collapsed sidebar, `w-14`). */
  vertical?: boolean
  labels?: Partial<PreferencesLabels>
  /** Called after the theme is stored and applied. */
  onThemeChange?: (theme: HqTheme) => void
  className?: string
}

export function ThemeToggle({
  lang,
  initialTheme = null,
  variant = "form",
  vertical = false,
  labels,
  onThemeChange,
  className,
}: ThemeToggleProps) {
  const text = labelsFor(lang, labels)
  const theme = useHqTheme(initialTheme)
  const sidebar = variant === "sidebar"

  const pick = (next: HqTheme) => chooseTheme(next, onThemeChange)

  const button = (value: HqTheme, label: string, Icon: typeof LightModeIcon) => {
    const on = theme === value
    return (
      <button
        type="button"
        aria-pressed={on}
        aria-label={label}
        title={label}
        data-theme-option={value}
        onClick={() => pick(value)}
        className={cn(
          "inline-flex h-7 min-w-8 cursor-pointer items-center justify-center px-2 transition-colors",
          "focus-visible:relative focus-visible:outline-none focus-visible:ring-2",
          sidebar
            ? "text-sidebar-muted hover:text-sidebar-foreground focus-visible:ring-sidebar-ring"
            : "text-muted-foreground hover:text-foreground focus-visible:ring-ring",
          on && (sidebar ? "bg-sidebar-accent text-sidebar-foreground" : "bg-accent text-foreground")
        )}
      >
        <Icon aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
      </button>
    )
  }

  return (
    <div
      role="group"
      aria-label={text.theme}
      data-slot="theme-toggle"
      className={cn(
        "inline-flex border",
        vertical ? "flex-col divide-y" : "divide-x",
        sidebar ? "border-sidebar-border divide-sidebar-border" : "border-border divide-border",
        className
      )}
    >
      {button("light", text.light, LightModeIcon)}
      {button("dark", text.dark, DarkModeIcon)}
    </div>
  )
}

// ── Language ────────────────────────────────────────────────────────────

export interface LanguageSelectProps {
  /** The language the product is showing now (e.g. next-intl's locale). */
  value: string
  /** Options, in order; default Español, English. */
  languages?: readonly HqLanguage[]
  /**
   * Called after `hq_lang` is written. Default: reload the page, so a
   * server-rendered product picks the new language up. If the cookie could
   * not be stored (cookies blocked) neither happens.
   */
  onLanguageChange?: (lang: string) => void
  variant?: PreferencesVariant
  /** Where the list opens: "down" (forms), "up" (sidebar foot), "right"
   *  (collapsed sidebar). Default: "down" for forms, "up" for sidebars. */
  direction?: "down" | "up" | "right"
  /** Globe only (collapsed sidebar); the language goes in the label. */
  iconOnly?: boolean
  labels?: Partial<PreferencesLabels>
  className?: string
}

export function LanguageSelect({
  value,
  languages = HQ_LANGUAGES,
  onLanguageChange,
  variant = "form",
  direction,
  iconOnly = false,
  labels,
  className,
}: LanguageSelectProps) {
  const text = labelsFor(value, labels)
  const sidebar = variant === "sidebar"
  const dir = direction ?? (sidebar ? "up" : "down")
  const current = languages.find((l) => l.code === value)
  const currentLabel = current?.label ?? value
  const accessible = `${text.language}: ${currentLabel}`

  const change = (next: string) => {
    chooseLanguage(next, { current: value, languages, onLanguageChange })
  }

  return (
    <SelectPrimitive.Root value={current ? value : undefined} onValueChange={change}>
      <SelectPrimitive.Trigger
        data-slot="language-select"
        aria-label={accessible}
        title={iconOnly ? accessible : undefined}
        className={cn(
          "group inline-flex h-7 cursor-pointer items-center border text-xs font-medium transition-colors outline-none",
          "focus-visible:ring-2",
          iconOnly ? "w-8 justify-center" : "gap-1.5 px-2",
          sidebar
            ? "border-sidebar-border text-sidebar-muted hover:text-sidebar-foreground data-[state=open]:text-sidebar-foreground focus-visible:ring-sidebar-ring"
            : "border-border text-muted-foreground hover:text-foreground data-[state=open]:text-foreground focus-visible:ring-ring",
          className
        )}
      >
        <LanguageIcon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.5} />
        {!iconOnly && (
          <>
            <span>
              <SelectPrimitive.Value>{currentLabel}</SelectPrimitive.Value>
            </span>
            <SelectPrimitive.Icon asChild>
              <ChevronDownIcon aria-hidden="true" className="size-3 shrink-0 opacity-70" strokeWidth={1.5} />
            </SelectPrimitive.Icon>
          </>
        )}
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          side={dir === "up" ? "top" : dir === "right" ? "right" : "bottom"}
          align={dir === "down" ? "end" : dir === "right" ? "end" : "start"}
          sideOffset={4}
          collisionPadding={8}
          className="z-50 max-h-[min(16rem,var(--radix-select-content-available-height))] min-w-[150px] border border-border bg-popover py-1 text-popover-foreground"
        >
          <SelectPrimitive.Viewport>
            {languages.map((l) => (
              <SelectPrimitive.Item
                key={l.code}
                value={l.code}
                lang={l.code}
                className={cn(
                  "flex w-full cursor-pointer select-none items-center justify-between gap-3 px-3 py-2 text-[13px] text-muted-foreground outline-none",
                  "data-[highlighted]:bg-accent data-[highlighted]:text-foreground",
                  "data-[state=checked]:font-medium data-[state=checked]:text-foreground"
                )}
              >
                <SelectPrimitive.ItemText>{l.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator>
                  <SelectedIcon aria-hidden="true" className="size-3.5 text-sidebar-primary" strokeWidth={2} />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}

// ── Both together ───────────────────────────────────────────────────────

export interface PreferencesControlsProps {
  /** The language the product is showing now; also the labels' language. */
  lang: string
  /** Theme the server read from `hq_theme`; null/omitted when unknown. */
  initialTheme?: HqTheme | null
  /** "form": centred under the sign-in card; "sidebar": sidebar foot. */
  variant?: PreferencesVariant
  /** Sidebar collapsed (`w-14`): stacked, language as a globe. */
  collapsed?: boolean
  languages?: readonly HqLanguage[]
  /** See `LanguageSelect`; default reloads the page. */
  onLanguageChange?: (lang: string) => void
  onThemeChange?: (theme: HqTheme) => void
  labels?: Partial<PreferencesLabels>
  className?: string
}

export function PreferencesControls({
  lang,
  initialTheme = null,
  variant = "form",
  collapsed = false,
  languages,
  onLanguageChange,
  onThemeChange,
  labels,
  className,
}: PreferencesControlsProps) {
  const sidebar = variant === "sidebar"
  const folded = sidebar && collapsed
  return (
    <div
      data-slot="preferences-controls"
      data-variant={variant}
      data-collapsed={folded || undefined}
      className={cn(
        "flex",
        folded
          ? "flex-col items-center gap-1.5 py-1"
          : sidebar
            ? "items-center justify-start gap-2.5 px-2.5 pt-0.5 pb-1.5"
            : "mt-8 items-center justify-center gap-2.5",
        className
      )}
    >
      <ThemeToggle
        lang={lang}
        initialTheme={initialTheme}
        variant={variant}
        vertical={folded}
        labels={labels}
        onThemeChange={onThemeChange}
      />
      <LanguageSelect
        value={lang}
        languages={languages}
        variant={variant}
        direction={folded ? "right" : undefined}
        iconOnly={folded}
        labels={labels}
        onLanguageChange={onLanguageChange}
      />
    </div>
  )
}

// ── Sync when the tab comes back ────────────────────────────────────────

export interface PreferencesSyncProps {
  /** The language the product is showing now. Without it no language
   *  change is reported. */
  lang?: string
  /**
   * Called when `hq_lang` changed elsewhere (another product, another tab)
   * to a valid language other than `lang`, once per value. Without it only
   * the theme is synced. A server-rendered product usually reloads here.
   */
  onLanguageChange?: (lang: string) => void
  languages?: readonly HqLanguage[]
}

/**
 * Mount once per page (e.g. in the root layout): when the tab comes back it
 * re-applies the theme from the cookie and reports a language change made
 * elsewhere — once per value, and never without `lang`. Renders nothing.
 */
export function usePreferencesSync({ lang, onLanguageChange, languages }: PreferencesSyncProps = {}): void {
  const latest = React.useRef({ lang, onLanguageChange })
  latest.current = { lang, onLanguageChange }
  const hasLangHandler = Boolean(onLanguageChange)
  React.useEffect(
    () =>
      startPreferencesSync({
        getLang: () => latest.current.lang,
        onLangChange: hasLangHandler ? (next) => latest.current.onLanguageChange?.(next) : undefined,
        supported: languages,
      }),
    [hasLangHandler, languages]
  )
}

export function PreferencesSync(props: PreferencesSyncProps): null {
  usePreferencesSync(props)
  return null
}
