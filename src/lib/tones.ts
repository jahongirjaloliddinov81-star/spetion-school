import type { Tone } from "@/components/ui";
import type { TicketStatus } from "./types";
export const statusTone: Record<TicketStatus, Tone> = {
  submitted: "neutral", under_review: "primary", assigned: "primary", in_progress: "warning", waiting_for_student: "danger", resolved: "success", closed: "neutral",
};
