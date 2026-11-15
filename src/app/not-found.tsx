import { getTranslations } from "next-intl/server";
import { Compass } from "lucide-react";
import { LinkButton } from "@/components/ui";

export default async function NotFound() {
  const t = await getTranslations("errors");
  return (
    <main className="grid min-h-[70dvh] place-items-center p-6">
      <div className="card max-w-md text-center">
        <Compass className="mx-auto size-10 text-primary" />
        <h1 className="mt-3 text-xl font-bold">{t("notFoundTitle")}</h1>
        <p className="mt-2 text-sm text-muted">{t("notFoundText")}</p>
        <div className="mt-5 flex justify-center gap-2">
          <LinkButton href="/">{t("website")}</LinkButton>
          <LinkButton href="/portal" variant="secondary">{t("home")}</LinkButton>
        </div>
      </div>
    </main>
  );
}
