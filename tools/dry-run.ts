// A full dry run of the payment flow with stand-ins for Stripe and the database. No keys, no network, no money.
//
//   deno run -A tools/dry-run.ts
//
// It starts a fake Stripe + fake database on one port, starts the three real functions against them,
// then walks an order through: checkout -> webhook -> status, plus the ways it must refuse.
import { signForTest } from "../supabase/functions/_shared/stripe.ts";

const MOCK = 9100, PORTS = { "create-checkout": 9101, "stripe-webhook": 9102, "order-status": 9103 };
const WH = "whsec_dryrun", SITE = "http://localhost:8780";

// ---------- stand-ins ----------
type Row = Record<string, unknown>;
const orders: Row[] = [], sessions: Record<string, Row> = {};
let lastSessionParams = new URLSearchParams();
const where = (u: URL) => (r: Row) => [...u.searchParams].every(([k, v]) => k === "select" || !v.startsWith("eq.") || String(r[k]) === decodeURIComponent(v.slice(3)));

const mock = Deno.serve({ port: MOCK, onListen() {} }, async (req) => {
  const u = new URL(req.url);
  if (u.pathname === "/rest/v1/orders") {
    if (req.method === "POST") { const row = { id: crypto.randomUUID(), ...(await req.json()) }; orders.push(row); return Response.json([row], { status: 201 }); }
    const hit = orders.filter(where(u));
    if (req.method === "PATCH") { const patch = await req.json(); hit.forEach((r) => Object.assign(r, patch)); return new Response(null, { status: 204 }); }
    return Response.json(hit);
  }
  if (u.pathname === "/v1/checkout/sessions" && req.method === "POST") {
    if (req.headers.get("authorization") !== "Bearer sk_test_dryrun") return Response.json({ error: { message: "bad key" } }, { status: 401 });
    lastSessionParams = new URLSearchParams(await req.text());
    const id = "cs_test_" + crypto.randomUUID().replaceAll("-", "");
    sessions[id] = { id, payment_status: "unpaid", payment_intent: "pi_test_1", url: `https://checkout.stripe.test/pay/${id}` };
    return Response.json(sessions[id]);
  }
  const m = u.pathname.match(/^\/v1\/checkout\/sessions\/(cs_[A-Za-z0-9_]+)$/);
  if (m) return sessions[m[1]] ? Response.json(sessions[m[1]]) : Response.json({ error: { message: "no such session" } }, { status: 404 });
  return new Response("not found", { status: 404 });
});

// ---------- the real functions ----------
const env = { SUPABASE_URL: `http://127.0.0.1:${MOCK}`, SUPABASE_SERVICE_ROLE_KEY: "service_dryrun", STRIPE_SECRET_KEY: "sk_test_dryrun",
  STRIPE_WEBHOOK_SECRET: WH, STRIPE_API_BASE: `http://127.0.0.1:${MOCK}`, SITE_URLS: `${SITE},https://shop.example` };
const procs = Object.entries(PORTS).map(([name, port]) =>
  new Deno.Command(Deno.execPath(), { args: ["run", "-A", `supabase/functions/${name}/index.ts`], env: { ...env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${port}` }, stdout: "null", stderr: "inherit" }).spawn());
const url = (name: keyof typeof PORTS) => `http://127.0.0.1:${PORTS[name]}`;
for (const name of Object.keys(PORTS) as (keyof typeof PORTS)[]) {
  for (let i = 0; i < 100; i++) { try { await (await fetch(url(name), { method: "OPTIONS" })).body?.cancel(); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
}

// ---------- the walk-through ----------
let failed = 0;
const check = (what: string, ok: boolean, detail = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${what}${ok || !detail ? "" : "  -> " + detail}`); if (!ok) failed++; };
const post = (name: keyof typeof PORTS, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url(name), { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE, Referer: SITE + "/checkout.html", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const customer = { name: "Test Buyer", email: "Buyer@Example.com", phone: "91234567" };

try {
  // 1. a normal order: a S$15 sticker, delivered
  let r = await post("create-checkout", { ...customer, items: [{ id: 61, opt: "", qty: 1 }], currency: "SGD", method: "deliver", address: "1 Orchard Road, #02-03, Singapore 238824", note: "Gift" });
  let d = await r.json();
  check("checkout returns a Stripe page", r.status === 200 && String(d.url).startsWith("https://checkout.stripe.test/"), JSON.stringify(d));
  const o = orders[0];
  check("order saved as pending with server prices", o?.status === "pending" && o.subtotal === 1500 && o.shipping === 1200 && o.total === 2700 && o.currency === "SGD", JSON.stringify(o));
  check("email normalised, session id stored", o?.customer_email === "buyer@example.com" && String(o?.stripe_session_id).startsWith("cs_test_"));
  check("Stripe is asked for the right amounts", lastSessionParams.get("line_items[0][price_data][unit_amount]") === "1500" && lastSessionParams.get("line_items[1][price_data][unit_amount]") === "1200" && lastSessionParams.get("line_items[0][price_data][currency]") === "sgd");
  check("customer returns to the shop's own thank-you page", String(lastSessionParams.get("success_url")).startsWith(`${SITE}/thanks.html?order=${d.order}&session_id=`), String(lastSessionParams.get("success_url")));
  check("product photo address is absolute", lastSessionParams.get("line_items[0][price_data][product_data][images][0]") === `${SITE}/assets/img/products/61.jpg`);
  check("CORS allows the shop", r.headers.get("access-control-allow-origin") === SITE);

  // 2. a price sent by the browser is ignored
  r = await post("create-checkout", { ...customer, items: [{ id: 13, opt: "L", qty: 1, price: 1, unit: 1 }], currency: "SGD", method: "collect" });
  d = await r.json();
  check("a tampered price is ignored (jacket still S$660)", orders[1]?.total === 66000, JSON.stringify(orders[1]?.total));

  // 3. refusals
  r = await post("create-checkout", { ...customer, items: [{ id: 1, opt: "", qty: 1 }], currency: "SGD", method: "collect" }); d = await r.json();
  check("a T-shirt without a size is refused with a clear message", r.status === 400 && /size/i.test(d.error), JSON.stringify(d));
  r = await post("create-checkout", { ...customer, email: "nope", items: [{ id: 61, qty: 1 }], currency: "SGD", method: "collect" }); d = await r.json();
  check("a bad email is refused", r.status === 400, JSON.stringify(d));
  r = await post("create-checkout", { ...customer, items: [{ id: 61, qty: 1 }], currency: "SGD", method: "deliver", address: "" }); await r.body?.cancel();
  check("delivery without an address is refused", r.status === 400);
  r = await post("create-checkout", { ...customer, items: [{ id: 61, qty: 1 }], currency: "SGD", method: "collect" }, { Origin: "https://evil.example", Referer: "https://evil.example/x" }); d = await r.json();
  check("a request from another site still returns to the shop, not to that site", String(lastSessionParams.get("success_url")).startsWith(SITE + "/"), String(lastSessionParams.get("success_url")));

  // 4. the webhook
  const sid = String(o.stripe_session_id);
  const event = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: sid, payment_status: "paid", payment_intent: "pi_test_1" } } });
  r = await post("stripe-webhook", event, { "Stripe-Signature": "t=1,v1=forged" }); await r.body?.cancel();
  check("a forged webhook is refused and changes nothing", r.status === 400 && o.status === "pending");
  r = await post("stripe-webhook", event, { "Stripe-Signature": await signForTest(event, WH) }); await r.body?.cancel();
  check("a genuine webhook marks the order paid", r.status === 200 && o.status === "paid" && !!o.paid_at, JSON.stringify(o.status));
  r = await post("stripe-webhook", event, { "Stripe-Signature": await signForTest(event, WH) }); await r.body?.cancel();
  check("a repeated webhook is harmless", r.status === 200 && o.status === "paid");

  // 5. order status
  r = await fetch(`${url("order-status")}?order=${o.number}&session_id=${sid}`, { headers: { Origin: SITE } }); d = await r.json();
  check("status shows the paid order without its internal id", r.status === 200 && d.status === "paid" && d.total === 2700 && !("id" in d) && !("customer_email" in d), JSON.stringify(d));
  r = await fetch(`${url("order-status")}?order=${o.number}&session_id=cs_test_wrong`, { headers: { Origin: SITE } }); await r.body?.cancel();
  check("status needs the matching session id", r.status === 404);
  // the customer returns before the webhook: status asks Stripe directly
  const o2 = orders[1]; sessions[String(o2.stripe_session_id)].payment_status = "paid";
  r = await fetch(`${url("order-status")}?order=${o2.number}&session_id=${o2.stripe_session_id}`, { headers: { Origin: SITE } }); d = await r.json();
  check("status confirms with Stripe when the webhook is late", d.status === "paid" && o2.status === "paid", JSON.stringify(d));

  // 6. the second payment of a two-currency bag: delivery is not charged twice
  r = await post("create-checkout", { ...customer, items: [{ id: 84, qty: 1 }], currency: "USD", method: "deliver", address: "1 Orchard Road, #02-03, Singapore 238824", linkedOrder: o.number }); d = await r.json();
  const o3 = orders[orders.length - 1];
  check("linked second payment waives delivery", r.status === 200 && o3.currency === "USD" && o3.shipping === 0 && o3.total === 12000 && o3.linked_order === o.number, JSON.stringify({ s: o3.shipping, t: o3.total, l: o3.linked_order }));
  r = await post("create-checkout", { ...customer, email: "someone.else@example.com", items: [{ id: 84, qty: 1 }], currency: "USD", method: "deliver", address: "1 Orchard Road, #02-03, Singapore 238824", linkedOrder: o.number }); await r.body?.cancel();
  check("someone else quoting that order number still pays delivery", orders[orders.length - 1].shipping === 1000, String(orders[orders.length - 1].shipping));
} finally {
  for (const p of procs) { try { p.kill(); } catch { /* already gone */ } }
  await mock.shutdown();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
Deno.exit(failed ? 1 : 0);
