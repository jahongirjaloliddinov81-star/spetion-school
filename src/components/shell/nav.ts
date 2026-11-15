import { Images,
  Bot, Brain, Bug, Building2, FileSearch, FileSignature, ShieldCheck, FileQuestion, FileText, FolderKanban, Globe, HelpCircle, KeySquare, Library, MessagesSquare, PackageSearch, PenLine, Table2,
  Award, BarChart3, BellRing, BookMarked, BookOpenCheck, CalendarDays, CalendarClock, ClipboardCheck,
  ClipboardList, Clock3, GraduationCap, LayoutDashboard, LifeBuoy, Megaphone, NotebookPen, Settings,
  Target, UserCheck, Users, type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/types";

export interface NavItem { href: string; key: string; icon: LucideIcon; roles: Role[]; group: "main" | "learning" | "school" | "admin" | "account" }

const ALL: Role[] = ["student", "teacher", "parent", "director", "admin"];
export const NAV: NavItem[] = [
  { href: "/portal", key: "dashboard", icon: LayoutDashboard, roles: ALL, group: "main" },
  { href: "/portal/timetable", key: "timetable", icon: Clock3, roles: ["student", "parent", "teacher"], group: "main" },
  { href: "/portal/journal", key: "journal", icon: GraduationCap, roles: ["student", "parent"], group: "main" },
  { href: "/portal/attendance", key: "attendance", icon: UserCheck, roles: ["student", "parent"], group: "main" },
  { href: "/portal/homework", key: "homework", icon: ClipboardList, roles: ["student", "parent"], group: "main" },
  { href: "/portal/teaching/gradebook", key: "gradebook", icon: BookOpenCheck, roles: ["teacher"], group: "main" },
  { href: "/portal/teaching/attendance", key: "takeAttendance", icon: ClipboardCheck, roles: ["teacher"], group: "main" },
  { href: "/portal/teaching/homework", key: "teacherHomework", icon: ClipboardList, roles: ["teacher"], group: "main" },
  { href: "/portal/exams", key: "exams", icon: FileQuestion, roles: ["student", "parent", "teacher"], group: "main" },
  { href: "/portal/school/classes", key: "classes", icon: BarChart3, roles: ["director", "admin"], group: "main" },
  { href: "/portal/messages", key: "messages", icon: MessagesSquare, roles: ALL, group: "main" },
  { href: "/portal/study-notes", key: "studyNotes", icon: BookMarked, roles: ALL, group: "learning" },
  { href: "/portal/assistant", key: "assistant", icon: Bot, roles: ["student", "teacher", "director", "admin"], group: "learning" },
  { href: "/portal/assistant/documents", key: "aiDocs", icon: FileSearch, roles: ["teacher", "director", "admin"], group: "learning" },
  { href: "/portal/library", key: "library", icon: Library, roles: ALL, group: "learning" },
  { href: "/portal/whiteboards", key: "whiteboards", icon: PenLine, roles: ["student", "teacher"], group: "learning" },
  { href: "/portal/notes", key: "myNotes", icon: NotebookPen, roles: ["student"], group: "learning" },
  { href: "/portal/planner", key: "planner", icon: Target, roles: ["student"], group: "learning" },
  { href: "/portal/topics", key: "topics", icon: Brain, roles: ["student"], group: "learning" },
  { href: "/portal/consultations", key: "consultations", icon: CalendarClock, roles: ["student", "teacher"], group: "learning" },
  { href: "/portal/achievements", key: "achievements", icon: Award, roles: ["student", "parent"], group: "learning" },
  { href: "/portal/calendar", key: "calendar", icon: CalendarDays, roles: ALL, group: "school" },
  { href: "/portal/announcements", key: "announcements", icon: Megaphone, roles: ALL, group: "school" },
  { href: "/portal/help", key: "help", icon: LifeBuoy, roles: ALL, group: "school" },
  { href: "/portal/school/projects", key: "projects", icon: FolderKanban, roles: ["teacher", "director", "admin"], group: "school" },
  { href: "/portal/documents", key: "documents", icon: FileText, roles: ["student", "parent", "director", "admin"], group: "school" },
  { href: "/portal/lost-found", key: "lostFound", icon: PackageSearch, roles: ALL, group: "school" },
  { href: "/portal/faq", key: "faq", icon: HelpCircle, roles: ALL, group: "school" },
  { href: "/portal/admin/users", key: "users", icon: Users, roles: ["admin"], group: "admin" },
  { href: "/portal/admin/school", key: "schoolSetup", icon: Building2, roles: ["admin", "director"], group: "admin" },
  { href: "/portal/admin/timetable", key: "timetableEditor", icon: Table2, roles: ["admin"], group: "admin" },
  { href: "/portal/admin/permissions", key: "permissions", icon: KeySquare, roles: ["admin"], group: "admin" },
  { href: "/portal/admin/content", key: "siteContent", icon: Globe, roles: ["admin", "director"], group: "admin" },
  { href: "/portal/admin/gallery", key: "gallery", icon: Images, roles: ["admin", "director"], group: "admin" },
  { href: "/portal/admin/consents", key: "consents", icon: FileSignature, roles: ["admin", "director"], group: "admin" },
  { href: "/portal/admin/errors", key: "errorLog", icon: Bug, roles: ["admin"], group: "admin" },
  { href: "/portal/consent", key: "consent", icon: ShieldCheck, roles: ["parent"], group: "account" },
  { href: "/portal/notifications", key: "notifications", icon: BellRing, roles: ALL, group: "account" },
  { href: "/portal/settings", key: "settings", icon: Settings, roles: ALL, group: "account" },
];
export const navFor = (role: Role) => NAV.filter((n) => n.roles.includes(role));
export const NotebookIcon = NotebookPen;
