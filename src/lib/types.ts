export type Role = "student" | "teacher" | "parent" | "director" | "admin";
export type L10n = Partial<Record<"en" | "uz" | "ru", string>>;

export interface Profile {
  id: string; role: Role; full_name: string; student_code: string | null;
  phone: string | null; avatar_path: string | null; bio: string | null;
  profile_completed?: boolean;
}
export interface Preferences {
  user_id: string; theme: "light" | "dark" | "system";
  accent: "spetion" | "royal" | "violet" | "emerald" | "teal" | "rose";
  density: "compact" | "comfortable"; font_scale: number; reduced_motion: boolean;
  sidebar_collapsed: boolean; ui_locale: "en" | "uz" | "ru"; content_locale: "en" | "uz" | "ru";
  dashboard_layout: { id: string; visible: boolean }[];
  notification_prefs: Record<string, boolean>;
  role_settings: Record<string, string>;
}
export interface Subject { id: string; code: string; name: L10n; color: string }
export interface ClassRow { id: string; grade: number; letter: string; home_room: string | null }
export type AttendanceStatus = "present" | "absent" | "late" | "excused" | "sick";
export type AssessmentKind = "daily" | "homework" | "classwork" | "quiz" | "monthly" | "midterm" | "final";
export type TicketStatus = "submitted" | "under_review" | "assigned" | "in_progress" | "waiting_for_student" | "resolved" | "closed";
