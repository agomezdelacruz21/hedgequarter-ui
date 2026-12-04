// ICON_DEFAULTS lives in ./icon-defaults.ts (separate file needed for Next.js 14 SWC)
export { ICON_DEFAULTS } from "./icon-defaults"

// === Navigation icons ===
export { LayoutDashboard as DashboardIcon } from "lucide-react"
export { Users as UsersIcon } from "lucide-react"
export { FileText as DocumentIcon } from "lucide-react"
export { ArrowLeftRight as TransactionsIcon } from "lucide-react"
export { MessageSquare as MessagesIcon } from "lucide-react"
export { Database as LedgerIcon } from "lucide-react"
export { Building2 as OrganizationIcon } from "lucide-react"
export { ScrollText as AuditIcon } from "lucide-react"
export { Search as AnalysisIcon } from "lucide-react"
export { BarChart3 as InvestigationsIcon } from "lucide-react"
export { Receipt as ExpensesIcon } from "lucide-react"
export { CreditCard as PaymentsIcon } from "lucide-react"
export { ShieldCheck as ComplianceIcon } from "lucide-react"
export { ListChecks as ChecklistIcon } from "lucide-react"
export { User as ProfileIcon } from "lucide-react"
export { BarChart3 as ChartIcon } from "lucide-react"
export { Key as KeyIcon } from "lucide-react"
export { Lock as LockIcon } from "lucide-react"
export { Mail as InvitationsIcon } from "lucide-react"
export { BookOpen as MethodologyIcon } from "lucide-react"

// === Footer / utility icons ===
export { Globe as LanguageIcon } from "lucide-react"
export { Sun as LightModeIcon } from "lucide-react"
export { Moon as DarkModeIcon } from "lucide-react"
export { Settings as SettingsIcon } from "lucide-react"
export { LogOut as SignOutIcon } from "lucide-react"
export { PanelLeftClose as CollapseIcon } from "lucide-react"
export { PanelLeftOpen as ExpandIcon } from "lucide-react"
export { Menu as MenuIcon } from "lucide-react"
export { X as CloseIcon } from "lucide-react"
export { ChevronDown as ChevronDownIcon } from "lucide-react"
// The chosen option in a list, e.g. the current language (0.4.0).
export { Check as SelectedIcon } from "lucide-react"
// Cross-product nav indicator. Renders the lucide ExternalLink glyph.
// Convention: cross-product links use a smaller variant
//   <ExternalLinkIcon {...ICON_DEFAULTS} className="w-3 h-3 opacity-60" />
// to match the visual weight of inline link affordances.
export { ExternalLink as ExternalLinkIcon } from "lucide-react"
// Product menu (sidebar «Hedgequarter» section): the HQ Auth launcher and
// "switch fund" entries.
export { Grip as AllProductsIcon } from "lucide-react"
export { Repeat as SwitchFundIcon } from "lucide-react"

// === Status icons ===
export { ContactRound as CounterpartiesIcon } from "lucide-react"
export { AlertTriangle as WarningIcon } from "lucide-react"
export { Clock as PendingIcon } from "lucide-react"
export { Send as SendIcon } from "lucide-react"
export { Banknote as BanknoteIcon } from "lucide-react"
// A wallet held by several signers (multisig), e.g. on Ledger's wallet graph.
export { Link as ChainIcon } from "lucide-react"
