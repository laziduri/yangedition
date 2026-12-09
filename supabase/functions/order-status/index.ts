// GET /functions/v1/order-status?order=YE-XXXXXXXX&session_id=cs_...
// The thank-you page asks this whether the order is paid. Both the order number and its Stripe session id must match,
// so an order cannot be looked up by guessing numbers. Only what the customer already knows is returned.
import { cors, db, json } from "../_shared/http.ts";
import { stripeGet } from "../_shared/stripe.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  const u = new URL(req.url);
  const number = (u.searchParams.get("order") || "").slice(0, 20), session = (u.searchParams.get("session_id") || "").slice(0, 200);
  if (!/^YE-[A-Z0-9]{8}$/.test(number) || !/^cs_[A-Za-z0-9_]+$/.test(session)) return json(req, 400, { error: "Unknown order." });

  try {
    const rows = await db(`orders?number=eq.${number}&stripe_session_id=eq.${encodeURIComponent(session)}&select=id,number,status,currency,subtotal,shipping,total,items,method,customer_name`);
    const o = rows?.[0];
    if (!o) return json(req, 404, { error: "Unknown order." });

    // The webhook normally marks the order paid within a second or two. If the customer gets back first, ask Stripe directly.
    if (o.status === "pending") {
      const secret = Deno.env.get("STRIPE_SECRET_KEY");
      if (secret) {
        const s = await stripeGet(`checkout/sessions/${session}`, secret);
        if (s.payment_status === "paid") {
          await db(`orders?id=eq.${o.id}&status=eq.pending`, { method: "PATCH", body: JSON.stringify({ status: "paid", paid_at: new Date().toISOString(), stripe_payment_intent: typeof s.payment_intent === "string" ? s.payment_intent : null }) });
          o.status = "paid";
        }
      }
    }
    // Reply with a fixed list of fields, whatever the database returned: never the email, phone, address or internal ids.
    return json(req, 200, {
      number: o.number, status: o.status, currency: o.currency, subtotal: o.subtotal, shipping: o.shipping, total: o.total,
      method: o.method, customer_name: o.customer_name,
      items: (o.items || []).map((l: Record<string, unknown>) => ({ name: l.name, opt: l.opt, qty: l.qty, unit: l.unit })),
    });
  } catch (e) {
    console.error("order-status failed:", e);
    return json(req, 500, { error: "We could not check the order just now." });
  }
});
