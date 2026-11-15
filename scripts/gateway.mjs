// Tiny API gateway for the LOCAL end-to-end test stack (never used in production):
//   /auth/v1      -> Supabase Auth (GoTrue)
//   /rest/v1      -> PostgREST
//   /storage/v1   -> minimal Storage emulation. Every upload, signed link and delete is checked
//                    by asking PostgREST *as the signed-in user* to insert/read/delete the row in
//                    storage.objects, so the real storage RLS policies from the migrations decide.
//   /functions/v1/embed -> deterministic stand-in for the gte-small embedding function
//                    (hashed bag of words, 384 numbers) so the semantic-search pipeline can be tested.
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const AUTH = "http://127.0.0.1:9999";
const REST = "http://127.0.0.1:3001";
const FILES = "/tmp/stack/files";
const SIGN_SECRET = crypto.randomBytes(32).toString("hex");
fs.mkdirSync(FILES, { recursive: true });

const json = (res, status, body) => { res.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "*" }); res.end(JSON.stringify(body)); };
const readBody = (req) => new Promise((ok) => { const chunks = []; req.on("data", (c) => chunks.push(c)); req.on("end", () => ok(Buffer.concat(chunks))); });
const userHeaders = (req) => ({ apikey: req.headers.apikey ?? "", authorization: req.headers.authorization ?? "", "accept-profile": "storage", "content-profile": "storage", "content-type": "application/json" });
const filePath = (bucket, name) => {
  const p = path.join(FILES, bucket, name);
  if (!p.startsWith(path.join(FILES, bucket) + path.sep)) throw new Error("bad path");
  return p;
};
const sign = (bucket, name, exp) => crypto.createHmac("sha256", SIGN_SECRET).update(`${bucket}/${name}/${exp}`).digest("hex");
const signedUrl = (bucket, name, expiresIn) => {
  const exp = Math.floor(Date.now() / 1000) + Number(expiresIn || 60);
  return `/object/sign/${bucket}/${name.split("/").map(encodeURIComponent).join("/")}?token=${exp}.${sign(bucket, name, exp)}`;
};
async function canRead(req, bucket, name) {
  const r = await fetch(`${REST}/objects?select=name&bucket_id=eq.${encodeURIComponent(bucket)}&name=eq.${encodeURIComponent(name)}`, { headers: userHeaders(req) });
  return r.ok && (await r.json()).length > 0;
}
function sub(req) {
  try { return JSON.parse(Buffer.from((req.headers.authorization ?? "").split(".")[1], "base64url").toString()).sub ?? null; } catch { return null; }
}
function cors(req, res) {
  if (req.method !== "OPTIONS") return false;
  res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS" });
  res.end();
  return true;
}

async function storage(req, res, rest) {
  if (cors(req, res)) return;
  const url = new URL(rest, "http://x");
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);   // ["object", ...]
  if (parts[0] !== "object") return json(res, 404, { message: "not emulated" });

  // GET /object/sign/{bucket}/{name}?token=  -> serve the file
  if (req.method === "GET" && parts[1] === "sign") {
    const [bucket, ...rest2] = parts.slice(2); const name = rest2.join("/");
    const [exp, sig] = (url.searchParams.get("token") ?? "").split(".");
    if (!sig || Number(exp) < Date.now() / 1000 || sig !== sign(bucket, name, exp)) return json(res, 400, { message: "invalid signature" });
    try {
      const meta = JSON.parse(fs.readFileSync(filePath(bucket, name) + ".meta"));
      res.writeHead(200, { "content-type": meta.type, "access-control-allow-origin": "*" });
      fs.createReadStream(filePath(bucket, name)).pipe(res);
    } catch { json(res, 404, { message: "not found" }); }
    return;
  }
  // POST /object/sign/{bucket}/{name} {expiresIn}  |  POST /object/sign/{bucket} {expiresIn, paths}
  if (req.method === "POST" && parts[1] === "sign") {
    const body = JSON.parse((await readBody(req)).toString() || "{}");
    const bucket = parts[2];
    if (parts.length > 3) {
      const name = parts.slice(3).join("/");
      return (await canRead(req, bucket, name)) ? json(res, 200, { signedURL: signedUrl(bucket, name, body.expiresIn) }) : json(res, 400, { message: "Object not found" });
    }
    const out = [];
    for (const name of body.paths ?? []) {
      out.push((await canRead(req, bucket, name)) ? { path: name, signedURL: signedUrl(bucket, name, body.expiresIn), error: null } : { path: name, signedURL: null, error: "Either the object does not exist or you do not have access to it" });
    }
    return json(res, 200, out);
  }
  // POST /object/{bucket}/{name}  -> upload (multipart from supabase-js, or raw body)
  if (req.method === "POST" || req.method === "PUT") {
    const bucket = parts[1]; const name = parts.slice(2).join("/");
    const raw = await readBody(req);
    let bytes = raw; let type = req.headers["content-type"] ?? "application/octet-stream";
    if (type.startsWith("multipart/form-data")) {
      const form = await new Request("http://x", { method: "POST", headers: { "content-type": type }, body: raw }).formData();
      const file = [...form.values()].find((v) => typeof v === "object");
      bytes = Buffer.from(await file.arrayBuffer()); type = file.type || "application/octet-stream";
    }
    const r = await fetch(`${REST}/objects`, { method: "POST", headers: { ...userHeaders(req), prefer: "return=minimal" }, body: JSON.stringify({ bucket_id: bucket, name, owner_id: sub(req) }) });
    if (!r.ok) return json(res, 403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" });
    fs.mkdirSync(path.dirname(filePath(bucket, name)), { recursive: true });
    fs.writeFileSync(filePath(bucket, name), bytes);
    fs.writeFileSync(filePath(bucket, name) + ".meta", JSON.stringify({ type }));
    return json(res, 200, { Key: `${bucket}/${name}`, Id: crypto.randomUUID() });
  }
  // DELETE /object/{bucket} {prefixes}
  if (req.method === "DELETE") {
    const bucket = parts[1];
    const { prefixes = [] } = JSON.parse((await readBody(req)).toString() || "{}");
    const removed = [];
    for (const name of prefixes) {
      const r = await fetch(`${REST}/objects?bucket_id=eq.${encodeURIComponent(bucket)}&name=eq.${encodeURIComponent(name)}`, { method: "DELETE", headers: { ...userHeaders(req), prefer: "return=representation" } });
      if (r.ok && (await r.json()).length) { removed.push({ name }); try { fs.rmSync(filePath(bucket, name)); fs.rmSync(filePath(bucket, name) + ".meta"); } catch {} }
    }
    return json(res, 200, removed);
  }
  return json(res, 404, { message: "not emulated" });
}

// Deterministic stand-in for gte-small: words hashed into 384 buckets, L2-normalised.
function fakeEmbedding(text) {
  const v = new Array(384).fill(0);
  for (const w of text.toLowerCase().normalize("NFKC").match(/\p{L}{3,}/gu) ?? []) {
    v[crypto.createHash("md5").update(w.slice(0, 6)).digest().readUInt16BE(0) % 384] += 1;
  }
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}
async function functions(req, res, rest) {
  if (cors(req, res)) return;
  if (!rest.startsWith("/embed") || req.method !== "POST") return json(res, 404, { message: "not emulated" });
  const r = await fetch(`${AUTH}/user`, { headers: { authorization: req.headers.authorization ?? "", apikey: req.headers.apikey ?? "" } });
  if (!r.ok) return json(res, 401, { error: "auth" });
  const { input } = JSON.parse((await readBody(req)).toString() || "{}");
  if (!Array.isArray(input) || input.length === 0 || input.length > 16) return json(res, 400, { error: "input" });
  return json(res, 200, { embeddings: input.map((t) => fakeEmbedding(String(t))) });
}

const proxies = { "/auth/v1": AUTH, "/rest/v1": REST };
http.createServer((req, res) => {
  if (req.url.startsWith("/storage/v1")) return void storage(req, res, req.url.slice(11)).catch((e) => json(res, 500, { message: String(e) }));
  if (req.url.startsWith("/functions/v1")) return void functions(req, res, req.url.slice(13)).catch((e) => json(res, 500, { message: String(e) }));
  const prefix = Object.keys(proxies).find((p) => req.url.startsWith(p));
  if (!prefix) return json(res, 404, { message: "not available in local stack" });
  const target = new URL(proxies[prefix] + (req.url.slice(prefix.length) || "/"));
  const headers = { ...req.headers, host: target.host };
  const p = http.request(target, { method: req.method, headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  p.on("error", (e) => { res.writeHead(502); res.end(String(e)); });
  req.pipe(p);
}).listen(54321, () => console.log("gateway on :54321"));
