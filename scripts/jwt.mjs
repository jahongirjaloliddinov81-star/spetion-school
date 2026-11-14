// Prints HS256 JWTs for the anon and service_role keys (local E2E stack only).
import crypto from "node:crypto";
const secret = process.argv[2];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sign = (payload) => {
  const head = b64({ alg: "HS256", typ: "JWT" });
  const body = b64(payload);
  const sig = crypto.createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
};
const exp = Math.floor(Date.now() / 1000) + 10 * 365 * 24 * 3600;
console.log(JSON.stringify({ anon: sign({ role: "anon", iss: "supabase", exp }), service: sign({ role: "service_role", iss: "supabase", exp }) }));
