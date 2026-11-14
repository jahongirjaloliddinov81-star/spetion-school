// Tiny API gateway for the local E2E stack: /auth/v1 -> Auth, /rest/v1 -> PostgREST.
import http from "node:http";
const routes = { "/auth/v1": "http://127.0.0.1:9999", "/rest/v1": "http://127.0.0.1:3001" };
http.createServer((req, res) => {
  const prefix = Object.keys(routes).find((p) => req.url.startsWith(p));
  if (!prefix) { res.writeHead(404, { "content-type": "application/json" }); res.end('{"message":"not available in local stack"}'); return; }
  const target = new URL(routes[prefix] + (req.url.slice(prefix.length) || "/"));
  const headers = { ...req.headers, host: target.host };
  const p = http.request(target, { method: req.method, headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  p.on("error", (e) => { res.writeHead(502); res.end(String(e)); });
  req.pipe(p);
}).listen(54321, () => console.log("gateway on :54321"));
