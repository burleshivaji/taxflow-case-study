/**
 * The single icon source for the whole app.
 *
 * One family (Lucide), one stroke width, three sizes. Components ask for a
 * semantic name — `<Icon name="verified" />` — never for a specific glyph, so
 * changing what "verified" looks like is a one-line change here rather than a
 * search across twenty files.
 */
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock,
  FileSearch,
  FileText,
  Filter,
  Flag,
  Folder,
  FolderOpen,
  Gift,
  GraduationCap,
  Hash,
  HeartPulse,
  HelpCircle,
  Home,
  Inbox,
  Info,
  KeyRound,
  Landmark,
  LayoutDashboard,
  ListChecks,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  Pencil,
  PiggyBank,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  Search,
  Send,
  Settings,
  Sigma,
  Sparkles,
  Sun,
  SunMoon,
  TrendingDown,
  TrendingUp,
  Upload,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react'

const REGISTRY = {
  // navigation
  dashboard: LayoutDashboard,
  returns: FolderOpen,
  tasks: ListChecks,
  messages: MessageSquare,
  aiQueue: Sparkles,
  documents: FileText,
  upload: Upload,
  admin: Settings,
  permissions: KeyRound,
  system: Palette,
  home: Home,

  // object types (search results, context rail)
  return: Folder,
  document: FileText,
  field: Hash,
  task: ListChecks,
  thread: MessageSquare,
  question: HelpCircle,

  // document types
  'W-2': Receipt,
  '1099-INT': Landmark,
  '1099-DIV': TrendingUp,
  '1099-NEC': Briefcase,
  '1099-B': TrendingDown,
  1098: Home,
  '1098-T': GraduationCap,
  'K-1': Users,
  '1095-A': HeartPulse,
  5498: PiggyBank,
  'Charitable receipt': Gift,
  'Property tax statement': Home,
  'Bank statement': FileText,
  'Business P&L': BarChart3,
  'Prior year return': Archive,

  // value states (the affordance system)
  ai_suggested: Sparkles,
  needs_approval: AlertTriangle,
  verified: CheckCircle2,
  editable: Pencil,
  calculated: Sigma,
  locked: Lock,

  // evidence kinds
  evidence: FileSearch,
  rule: Scale,
  prior_year: Archive,

  // actions & chrome
  accept: Check,
  reject: XCircle,
  edit: Pencil,
  flag: Flag,
  clarify: HelpCircle,
  reextract: RefreshCw,
  send: Send,
  close: X,
  menu: Menu,
  search: Search,
  filter: Filter,
  plus: Plus,
  next: ArrowRight,
  back: ArrowLeft,
  chevronRight: ChevronRight,
  chevronDown: ChevronDown,
  signOut: LogOut,
  clock: Clock,
  calendar: Calendar,
  empty: Inbox,

  // people & tone
  user: User,
  firm: Building2,
  info: Info,
  warning: AlertTriangle,
  error: AlertCircle,
  success: CheckCircle2,
  dot: Circle,

  // theme
  themeLight: Sun,
  themeDark: Moon,
  themeSystem: SunMoon,
}

export function Icon({ name, size = 16, strokeWidth = 1.75, className = '', ...rest }) {
  const Glyph = REGISTRY[name] || HelpCircle
  return (
    <Glyph
      size={size}
      strokeWidth={strokeWidth}
      className={`icon ${className}`.trim()}
      aria-hidden="true"
      focusable="false"
      {...rest}
    />
  )
}

/** Document-type icon with a sensible fallback for unmapped types. */
export function DocIcon({ docType, size = 16, ...rest }) {
  return <Icon name={REGISTRY[docType] ? docType : 'document'} size={size} {...rest} />
}

export default Icon
