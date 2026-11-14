"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const uuid = z.guid();
async function db() { return createClient(); }
const done = () => revalidatePath("/portal/admin/school");

export async function addYear(form: FormData) {
  const p = z.object({ name: z.string().trim().min(4).max(30), starts: date, ends: date }).safeParse(Object.fromEntries(form));
  if (!p.success || p.data.ends <= p.data.starts) return;
  await (await db()).from("academic_years").insert({ name: p.data.name, starts_on: p.data.starts, ends_on: p.data.ends });
  done();
}
export async function setCurrentYear(id: string) {
  const supabase = await db();
  await supabase.from("academic_years").update({ is_current: false }).eq("is_current", true);
  await supabase.from("academic_years").update({ is_current: true }).eq("id", id);
  done();
}
export async function addTerm(form: FormData) {
  const p = z.object({ yearId: uuid, name: z.string().trim().min(1).max(40), starts: date, ends: date }).safeParse(Object.fromEntries(form));
  if (!p.success || p.data.ends <= p.data.starts) return;
  await (await db()).from("academic_terms").insert({ year_id: p.data.yearId, name: p.data.name, starts_on: p.data.starts, ends_on: p.data.ends });
  done();
}
export async function saveSubject(form: FormData) {
  const p = z.object({ id: uuid.or(z.literal("")), code: z.string().trim().regex(/^[a-z0-9_]{2,30}$/), en: z.string().trim().min(1).max(80), uz: z.string().trim().min(1).max(80), ru: z.string().trim().min(1).max(80), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), active: z.string().optional() }).safeParse(Object.fromEntries(form));
  if (!p.success) return;
  const row = { code: p.data.code, name: { en: p.data.en, uz: p.data.uz, ru: p.data.ru }, color: p.data.color, is_active: p.data.active === "on" };
  const supabase = await db();
  if (p.data.id) await supabase.from("subjects").update(row).eq("id", p.data.id); else await supabase.from("subjects").insert(row);
  done();
}
export async function addClass(form: FormData) {
  const p = z.object({ yearId: uuid, grade: z.coerce.number().int().min(1).max(11), letter: z.string().trim().min(1).max(3), room: z.string().max(20) }).safeParse(Object.fromEntries(form));
  if (!p.success) return;
  await (await db()).from("classes").insert({ year_id: p.data.yearId, grade: p.data.grade, letter: p.data.letter.toUpperCase(), home_room: p.data.room || null });
  done();
}
export async function setSupervisor(classId: string, form: FormData) {
  const teacher = String(form.get("teacherId") ?? "");
  const supabase = await db();
  if (!teacher) await supabase.from("class_supervisors").delete().eq("class_id", classId);
  else if (uuid.safeParse(teacher).success) await supabase.from("class_supervisors").upsert({ class_id: classId, teacher_id: teacher });
  done();
}
export async function saveBells(form: FormData) {
  const supabase = await db();
  const rows: { period: number; starts_at: string; ends_at: string }[] = [];
  for (let p = 1; p <= 12; p++) {
    const s = String(form.get(`s${p}`) ?? ""), e = String(form.get(`e${p}`) ?? "");
    if (/^\d{2}:\d{2}$/.test(s) && /^\d{2}:\d{2}$/.test(e) && e > s) rows.push({ period: p, starts_at: s, ends_at: e });
  }
  if (rows.length) await supabase.from("bell_periods").upsert(rows);
  done();
}
export async function saveSettings(form: FormData) {
  const kinds = ["daily", "homework", "classwork", "quiz", "monthly", "midterm", "final"];
  const weights = Object.fromEntries(kinds.map((k) => [k, Math.max(0, Math.min(10, Number(form.get(`w_${k}`) ?? 1) || 0))]));
  const vis = String(form.get("visibility"));
  if (!["full", "anonymous", "hidden"].includes(vis)) return;
  await (await db()).from("school_settings").update({ ranking_visibility: vis, ranking_weights: weights, notify_parents_on_absence: form.get("notifyParents") === "on", updated_at: new Date().toISOString() }).eq("id", 1);
  done();
}
