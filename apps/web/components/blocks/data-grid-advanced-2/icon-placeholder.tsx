import type { ComponentType } from "react"
import {
  AlertCircle,
  Banknote,
  Calendar,
  ChartLine,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  Columns3,
  Copy,
  CopyPlus,
  Download,
  Eye,
  Filter,
  FunnelX,
  Globe,
  Info,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  Settings2,
  Star,
  Store,
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Wrench,
  X,
} from "lucide-react"

/**
 * Registry blocks ship a multi-library IconPlaceholder that imports from a
 * `/(create)` route this project does not have. Accept every icon-library prop
 * the template passes but resolve the lucide name only: names arrive as
 * `InfoIcon` while lucide exports `Info`.
 *
 * Explicit named imports only — `import * as Icons from "lucide-react"` breaks
 * tree-shaking and pulls the entire ~815 KB icon library into client chunks.
 */
const ICONS = {
  AlertCircle,
  Banknote,
  Calendar,
  ChartLine,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  Columns3,
  Copy,
  CopyPlus,
  Download,
  Eye,
  Filter,
  FunnelX,
  Globe,
  Info,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  Settings2,
  Star,
  Store,
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Wrench,
  X,
} as unknown as Record<string, ComponentType<Record<string, unknown>>>

type PlaceholderProps = {
  lucide: string
  className?: string
  [key: string]: unknown
}

export function IconPlaceholder({
  lucide,
  className,
  ...rest
}: PlaceholderProps) {
  const base = lucide.endsWith("Icon") ? lucide.slice(0, -4) : lucide
  const Cmp = ICONS[base]
  if (!Cmp) return <span className={className} aria-hidden="true" />
  return <Cmp className={className} aria-hidden="true" {...rest} />
}
