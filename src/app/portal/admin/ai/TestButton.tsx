"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Loader2, PlugZap } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { testAi, type AiTest } from "./actions";

export function TestButton({ purpose }: { purpose: "learn" | "teacher" }) {
  const t = useTranslations("aiAdmin");
  const [r, setR] = useState<AiTest | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => setR(await testAi(purpose)))}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <PlugZap className="size-4" />}{t("test")}
      </Button>
      {r?.ok && <Alert tone="success">{t("testOk", { ms: r.ms ?? 0 })}</Alert>}
      {r?.error && (
        <Alert tone="danger">
          {t(`testError.${r.error}`)}{r.status ? ` (${r.status})` : ""}
          {r.reason && <span className="mt-1 block break-words font-mono text-xs opacity-80">{t("reasonLabel")} {r.reason}</span>}
        </Alert>
      )}
    </div>
  );
}
