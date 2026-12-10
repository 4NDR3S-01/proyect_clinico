import {
  ArrowLeft,
  Bell,
  BellRing,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  Clock3,
  FileImage,
  FilePlus,
  FileText,
  Folder,
  HeartPulse,
  House,
  IdCard,
  ImagePlus,
  Inbox,
  Info,
  KeyRound,
  LockKeyhole,
  LogIn,
  LogOut,
  Mail,
  MailCheck,
  MapPin,
  Phone,
  Pill,
  RefreshCw,
  Search,
  Send,
  Share2,
  Shapes,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserCheck,
  UserPlus,
  UserRound,
  X,
  Eye,
  EyeOff,
  type LucideIcon,
} from "lucide-react-native";

/*
 * Íconos Lucide, los mismos del frontend web (lucide-react). Los nombres son los que
 * la app ya usaba, para no tocar cada pantalla; cada uno apunta al ícono que la web
 * usa para lo mismo (p. ej. Stethoscope para servicios y citas médicas).
 */
const icons = {
  "account-check-outline": UserCheck,
  "account-heart-outline": HeartPulse,
  "account-outline": UserRound,
  "account-plus-outline": UserPlus,
  "alert-circle-outline": CircleAlert,
  "arrow-left": ArrowLeft,
  "bell-outline": Bell,
  "bell-ring-outline": BellRing,
  "calendar-blank-outline": Calendar,
  "calendar-check-outline": CalendarCheck2,
  "calendar-clock-outline": CalendarClock,
  "calendar-month-outline": CalendarDays,
  "calendar-outline": Calendar,
  "calendar-plus": CalendarPlus,
  "camera-outline": Camera,
  "card-account-details-outline": IdCard,
  check: Check,
  "check-circle-outline": CircleCheck,
  "chevron-down": ChevronDown,
  "chevron-right": ChevronRight,
  "chevron-up": ChevronUp,
  "clock-outline": Clock3,
  close: X,
  "delete-outline": Trash2,
  "email-check-outline": MailCheck,
  "email-fast-outline": Send,
  "email-outline": Mail,
  "export-variant": Share2,
  "eye-off-outline": EyeOff,
  "eye-outline": Eye,
  "file-document-outline": FileText,
  "file-document-plus-outline": ClipboardList,
  "file-image-outline": FileImage,
  "file-pdf-box": FileText,
  "file-plus-outline": FilePlus,
  "folder-outline": Folder,
  "home-variant-outline": House,
  "image-plus": ImagePlus,
  "inbox-outline": Inbox,
  "information-outline": Info,
  "lock-check-outline": LockKeyhole,
  "lock-outline": LockKeyhole,
  "lock-question": KeyRound,
  login: LogIn,
  logout: LogOut,
  magnify: Search,
  "map-marker-outline": MapPin,
  "phone-outline": Phone,
  pill: Pill,
  refresh: RefreshCw,
  "shape-outline": Shapes,
  "shield-key-outline": KeyRound,
  "shield-lock-outline": ShieldCheck,
  "tooth-outline": Stethoscope,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

export function Icon({
  name,
  size = 20,
  color,
  strokeWidth = 2,
}: {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  const Glyph = icons[name];
  return (
    <Glyph
      size={size}
      color={color}
      strokeWidth={strokeWidth}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
