"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Play } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { startExam } from "../actions";

export function StartButton({ examId, resume }: { examId: string; resume: boolean }) {
  const t = useTranslations("exams");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <Button disabled={pending} onClick={() => start(async () => { const r = await startExam(examId); if (r.error) setError(r.error); else router.refresh(); })}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}{resume ? t("resume") : t("start")}
      </Button>
      {error && <Alert tone="danger">{error === "notAllowed" ? t("notAllowed") : error}</Alert>}
    </div>
  );
}
