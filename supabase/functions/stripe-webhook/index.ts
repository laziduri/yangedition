// POST /functions/v1/stripe-webhook
// Stripe calls this when a payment page completes or expires. It is the only thing that marks an order paid,
// and it only acts on messages that carry a valid Stripe signature.
import { db } from "../_shared/http.ts";
import { verifyStripeSignature } from "../_shared/stripe.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Use POST.", { status: 405 });
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET") || "";
  const raw = await req.text();
  if (!(await verifyStripeSignature(raw, req.headers.get("stripe-signature"), secret))) {
    return new Response("Bad signature.", { status: 400 });
  }

  try {
    const event = JSON.parse(raw);
    const s = event.data?.object;
    const paid = (event.type === "checkout.session.completed" && s?.payment_status === "paid") || event.type === "checkout.session.async_payment_succeeded";
    if (paid && s?.id) {
      // only a pending order becomes paid, so a repeated message changes nothing
      await db(`orders?stripe_session_id=eq.${encodeURIComponent(s.id)}&status=eq.pending`, {
        method: "PATCH",
        body: JSON.stringify({ status: "paid", paid_at: new Date().toISOString(), stripe_payment_intent: typeof s.payment_intent === "string" ? s.payment_intent : null }),
      });
    } else if ((event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") && s?.id) {
      await db(`orders?stripe_session_id=eq.${encodeURIComponent(s.id)}&status=eq.pending`, { method: "PATCH", body: JSON.stringify({ status: "expired" }) });
    }
    return new Response(JSON.stringify({ received: true }), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error("stripe-webhook failed:", e);
    return new Response("Error.", { status: 500 });   // Stripe will send the message again
  }
});
