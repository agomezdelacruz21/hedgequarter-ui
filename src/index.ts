// Utilities
export { cn } from "./utils"

// Base components
export { Button, buttonVariants } from "./button"
export { Input } from "./input"
export { Textarea } from "./textarea"
export { Badge, badgeVariants } from "./badge"
export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
} from "./card"
export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
} from "./table"
export { Separator } from "./separator"
export { Spinner } from "./spinner"
export { PageHeader, PageHeaderTitle, PageHeaderDescription } from "./page-header"

// Radix components
export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "./dialog"
export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./select"
export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants } from "./tabs"
export { Checkbox } from "./checkbox"
export { Switch } from "./switch"

// Sidebar
export {
  SidebarShell,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarSection,
  SidebarSectionLabel,
  NavItem,
  NavItemIcon,
  NavItemBadge,
} from "./sidebar"

// Product menu — the sidebar's «Hedgequarter» section (login unificado, fase 7)
export {
  ProductMenu,
  productMenuEntries,
  PRODUCT_MENU_LABELS,
  HQ_PRODUCT_ORDER,
} from "./product-menu"
export type {
  HqProduct,
  ProductMenuProps,
  ProductMenuLabels,
  ProductMenuEntry,
} from "./product-menu"

// Shared theme and language (logins homogéneos, fase 1a) — cookies hq_theme / hq_lang
export {
  HQ_THEME_COOKIE,
  HQ_LANG_COOKIE,
  HQ_PREFERENCE_MAX_AGE,
  HQ_COOKIE_DOMAIN,
  HQ_THEMES,
  HQ_DEFAULT_THEME,
  HQ_DEFAULT_LANG,
  HQ_LANGUAGES,
  HQ_LANGUAGE_CODES,
  HQ_MIGRATED_KEY,
  PREFERENCES_LABELS,
  languageCodes,
  readCookie,
  countCookie,
  parseTheme,
  parseLang,
  readThemeCookie,
  readLangCookie,
  resolveTheme,
  parseAcceptLanguage,
  matchLanguage,
  resolveLanguage,
  getServerPreferences,
  getServerPreferencesFromHeaders,
  cookieDomainFor,
  serializePreferenceCookie,
  expireHostOnlyCookie,
  preferenceRenewalHeaders,
  isDocumentNavigation,
  renewPreferenceCookies,
  writeThemeCookie,
  writeLangCookie,
  systemPrefersLight,
  getBrowserTheme,
  getBrowserLanguage,
  applyTheme,
  applyLang,
  setTheme,
  getAppliedTheme,
  startPreferencesSync,
  forgetLanguageNotice,
} from "./preferences"
export type { HqTheme, HqLanguage, SupportedLanguages, PreferencesLabels, HeadersLike, RequestLike } from "./preferences"
export { hqPreferencesScript } from "./preferences-script"
export type { HqPreferencesScriptOptions } from "./preferences-script"
export {
  ThemeToggle,
  LanguageSelect,
  PreferencesControls,
  PreferencesSync,
  usePreferencesSync,
  useHqTheme,
  chooseTheme,
  chooseLanguage,
} from "./preferences-controls"
export type {
  ThemeToggleProps,
  LanguageSelectProps,
  PreferencesControlsProps,
  PreferencesSyncProps,
  PreferencesVariant,
} from "./preferences-controls"

// Icon defaults — isolated in own module for Next.js 14 SWC compatibility
export { ICON_DEFAULTS } from "./icon-defaults"
// Icon components — explicit re-exports (export * breaks Next.js 14 SWC)
export {
  DashboardIcon,
  UsersIcon,
  DocumentIcon,
  TransactionsIcon,
  MessagesIcon,
  LedgerIcon,
  OrganizationIcon,
  AuditIcon,
  AnalysisIcon,
  InvestigationsIcon,
  ExpensesIcon,
  PaymentsIcon,
  ComplianceIcon,
  ChecklistIcon,
  ProfileIcon,
  ChartIcon,
  KeyIcon,
  LockIcon,
  InvitationsIcon,
  LanguageIcon,
  LightModeIcon,
  DarkModeIcon,
  SettingsIcon,
  SignOutIcon,
  CollapseIcon,
  ExpandIcon,
  MenuIcon,
  CloseIcon,
  ChevronDownIcon,
  SelectedIcon,
  ExternalLinkIcon,
  AllProductsIcon,
  SwitchFundIcon,
  WarningIcon,
  PendingIcon,
  SendIcon,
  BanknoteIcon,
  ChainIcon,
} from "./icons"

// Product entry and error screen (logins homogéneos, fase 2b)
export {
  authErrorKind,
  safeNextPath,
  signedOutNotice,
  AUTH_ERROR_KINDS,
  DEFAULT_BLOCKED_NEXT_PATHS,
  SIGNED_OUT_PARAM,
  HQ_NOTICE_PARAM,
  HQ_NOTICE_SIGNED_OUT,
} from "./auth-entry"
export type { AuthErrorKind } from "./auth-entry"
export { AuthErrorScreen, AUTH_ERROR_LABELS, displayableErrorCode } from "./auth-error-screen"
export type { AuthErrorScreenProps, AuthErrorLabels, AuthErrorCopy } from "./auth-error-screen"

// Session watcher (logins homogéneos, fase 3f) — back-channel logout reaches open tabs
export {
  startSessionWatch,
  checkSession,
  signedOutEntryUrl,
  sessionCheckPayload,
  sessionCheckResponse,
  SESSION_CHECK_HEADERS,
  SESSION_CHECK_INTERVAL_MS,
  SESSION_CHECK_TIMEOUT_MS,
  SESSION_CHECK_MIN_GAP_MS,
} from "./session-watch"
export type { SessionCheckResult, SessionCheckBody, SessionWatchOptions } from "./session-watch"
export { SessionWatch, useSessionWatch } from "./session-watch-client"
export type { SessionWatchProps } from "./session-watch-client"
