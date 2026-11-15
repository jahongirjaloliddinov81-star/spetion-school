import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";

/** Postgres error code raised by the database rate limiter. */
export const RATE_LIMITED = "P0429";

/**
 * A privacy-friendly key for the current visitor: a salted hash of their IP address.
 * The IP itself is never stored.
 */
export async function visitorKey(): Promise<string> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "unknown").split(",")[0].trim();
  const salt = process.env.RATE_LIMIT_SALT ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "spetion";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}
