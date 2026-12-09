// Try the whole checkout on this computer with no keys and no money.
//
//   deno run -A tools/dev-payments.ts
//   then set   checkoutApi: 'http://127.0.0.1:9200'   in data/config.js and open http://localhost:8780
//
// It runs the three real functions against a stand-in database and a stand-in Stripe whose "payment page"
// simply approves the payment and sends you back to the shop. Stop it with Ctrl+C. Never use this in production.
const MOCK = 9100, API = 9200, PORTS: Record<string, number> = { "create-checkout": 9101, "stripe-webhook": 9102, "order-status": 9103 };

type Row = Record<string, unknown>;
const orders: Row[] = [], sessions: Record<string, Row> = {};
const where = (u: URL) => (r: Row) => [...u.searchParams].every(([k, v]) => k === "select" || !v.startsWith("eq.") || String(r[k]) === decodeURIComponent(v.slice(3)));

Deno.serve({ port: MOCK, onListen() {} }, async (req) => {
  const u = new URL(req.url);
  if (u.pathname === "/rest/v1/orders") {
    if (req.method === "POST") { const row = { id: crypto.randomUUID(), ...(await req.json()) }; orders.push(row); return Response.json([row], { status: 201 }); }
    const hit = orders.filter(where(u));
    if (req.method === "PATCH") { const patch = await req.json(); hit.forEach((r) => Object.assign(r, patch)); return new Response(null, { status: 204 }); }
    return Response.json(hit);
  }
  if (u.pathname === "/v1/checkout/sessions" && req.method === "POST") {
    const p = new URLSearchParams(await req.text());
    const id = "cs_test_" + crypto.randomUUID().replaceAll("-", "");
    sessions[id] = { id, payment_status: "unpaid", payment_intent: "pi_test_" + id.slice(8, 16), success_url: p.get("success_url"), url: `http://127.0.0.1:${MOCK}/pay/${id}` };
    return Response.json(sessions[id]);
  }
  let m = u.pathname.match(/^\/v1\/checkout\/sessions\/(cs_[A-Za-z0-9_]+)$/);
  if (m) return sessions[m[1]] ? Response.json(sessions[m[1]]) : Response.json({ error: { message: "no such session" } }, { status: 404 });
  m = u.pathname.match(/^\/pay\/(cs_[A-Za-z0-9_]+)$/);
  if (m && sessions[m[1]]) {   // the stand-in payment page: approve and go back to the shop
    sessions[m[1]].payment_status = "paid";
    return Response.redirect(String(sessions[m[1]].success_url).replace("{CHECKOUT_SESSION_ID}", m[1]), 303);
  }
  return new Response("not found", { status: 404 });
});

const env = { SUPABASE_URL: `http://127.0.0.1:${MOCK}`, SUPABASE_SERVICE_ROLE_KEY: "service_dev", STRIPE_SECRET_KEY: "sk_test_dev",
  STRIPE_WEBHOOK_SECRET: "whsec_dev", STRIPE_API_BASE: `http://127.0.0.1:${MOCK}`, SITE_URLS: "http://localhost:8780" };
for (const [name, port] of Object.entries(PORTS)) {
  new Deno.Command(Deno.execPath(), { args: ["run", "-A", `supabase/functions/${name}/index.ts`], env: { ...env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${port}` }, stdout: "null", stderr: "inherit" }).spawn();
}

// one address for the shop to call, the way Supabase serves functions: /<function-name>
Deno.serve({ port: API, onListen() { console.log(`payments stand-in ready: set checkoutApi to http://127.0.0.1:${API}`); } }, (req) => {
  const u = new URL(req.url), name = u.pathname.split("/").filter(Boolean)[0];
  if (!PORTS[name]) return new Response("not found", { status: 404 });
  return fetch(`http://127.0.0.1:${PORTS[name]}${u.search}`, { method: req.method, headers: req.headers, body: req.body, redirect: "manual" });
});
