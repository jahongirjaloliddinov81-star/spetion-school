"use client";
import { useTranslations } from "next-intl";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button, LinkButton } from "@/components/ui";
import { useReportError } from "./ErrorReporter";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errors");
  useReportError(error);
  return (
    <main className="grid min-h-[70dvh] place-items-center p-6">
      <div className="card max-w-md text-center">
        <TriangleAlert className="mx-auto size-10 text-warning" />
        <h1 className="mt-3 text-xl font-bold">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted">{t("text")}</p>
        {error.digest && <p className="mt-2 font-mono text-xs text-muted">{t("code", { code: error.digest })}</p>}
        <div className="mt-5 flex justify-center gap-2">
          <Button onClick={reset}><RotateCcw className="size-4" />{t("retry")}</Button>
          <LinkButton href="/portal" variant="secondary">{t("home")}</LinkButton>
        </div>
      </div>
    </main>
  );
}
