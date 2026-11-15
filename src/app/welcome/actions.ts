"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type WelcomeState = { error?: "name" | "gender" | "class" | "birth" | "phone" | "generic" };

const schema = z.object({
  firstName: z.string().trim().min(2).max(60),
  lastName: z.string().trim().min(2).max(60),
  gender: z.enum(["male", "female"]),
  classId: z.guid(),
  birthDate: z.iso.date(),
  phone: z.string().trim().max(20).regex(/^(\+?[0-9 ()-]{7,20})?$/),
});

/** First sign-in: the student saves their own details (database checks them again). */
export async function completeProfile(_: WelcomeState, form: FormData): Promise<WelcomeState> {
  const p = schema.safeParse(Object.fromEntries(form));
  if (!p.success) {
    const field = String(p.error.issues[0]?.path[0] ?? "");
    return { error: field === "gender" ? "gender" : field === "classId" ? "class" : field === "birthDate" ? "birth" : field === "phone" ? "phone" : "name" };
  }
  const d = p.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_my_profile", {
    p_first: d.firstName, p_last: d.lastName, p_gender: d.gender, p_class: d.classId, p_birth: d.birthDate, p_phone: d.phone || null,
  });
  if (error) {
    const m = error.message;
    return { error: m === "birth" ? "birth" : m === "phone" ? "phone" : m === "class" ? "class" : m === "name" ? "name" : "generic" };
  }
  redirect("/portal");
}
