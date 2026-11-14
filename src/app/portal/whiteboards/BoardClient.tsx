"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Board, type BoardData } from "@/components/whiteboard/Board";
import { Button, Textarea } from "@/components/ui";
import { saveBoard, saveNote } from "./actions";

export function BoardClient({ boardId, data, readOnly, title }: { boardId: string; data: BoardData; readOnly: boolean; title: string }) {
  return <Board initial={data} readOnly={readOnly} title={title} onSave={readOnly ? undefined : (d) => saveBoard(boardId, d)} />;
}
export function NoteBox({ boardId, initial }: { boardId: string; initial: string }) {
  const t = useTranslations("whiteboard");
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <Textarea value={v} onChange={(e) => { setV(e.target.value); setMsg(""); }} placeholder={t("notePlaceholder")} aria-label={t("myNotes")} />
      <div className="flex items-center gap-2"><Button size="sm" disabled={pending} onClick={() => start(async () => setMsg((await saveNote(boardId, v)) ? t("saved") : t("saveError")))}>{t("saveNote")}</Button>
        <span className="text-xs text-muted" role="status">{msg}</span></div>
    </div>
  );
}
