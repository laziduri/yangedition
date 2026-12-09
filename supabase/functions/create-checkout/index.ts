// POST /functions/v1/create-checkout
// The shop sends the bag and the customer's details. This function prices the bag from the server's own catalog,
// records the order as pending, opens a Stripe Checkout page for it and returns that page's address.
import { cors, db, json, returnBase } from "../_shared/http.ts";
import { OrderError, orderNumber, priceCart } from "../_shared/pricing.ts";
import { stripePost } from "../_shared/stripe.ts";

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "Use POST." });

  const secret = Deno.env.get("STRIPE_SECRET_KEY");
  if (!secret) return json(req, 500, { error: "Payments are not set up yet." });

  try {
    const body = await req.json();
    const method = body.method === "deliver" ? "deliver" : "collect";
    const currency = clean(body.currency, 3).toUpperCase();
    const name = clean(body.name, 120), email = clean(body.email, 200).toLowerCase(), phone = clean(body.phone, 40);
    const address = method === "deliver" ? clean(body.address, 400) : "";
    const note = clean(body.note, 1000);
    if (!name || !phone) throw new OrderError("Please give your name and phone number.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new OrderError("Please check your email address.");
    if (method === "deliver" && address.length < 8) throw new OrderError("Please give a delivery address.");

    // A bag with two currencies is paid in two steps. The second step names the first order,
    // and if that order is paid, was for delivery and belongs to the same email, delivery is not charged again.
    let linked: string | null = null, shippingPaid = false;
    const linkedNumber = clean(body.linkedOrder, 20);
    if (linkedNumber) {
      const rows = await db(`orders?number=eq.${encodeURIComponent(linkedNumber)}&select=number,status,customer_email,method`);
      if (rows?.[0] && rows[0].status === "paid" && rows[0].customer_email === email && rows[0].method === method) { linked = rows[0].number; shippingPaid = true; }
    }

    const priced = priceCart(body.items, currency, method, shippingPaid);
    const number = orderNumber();
    const base = returnBase(req);

    const [order] = await db("orders", {
      method: "POST", prefer: "return=representation",
      body: JSON.stringify({
        number, status: "pending", currency: priced.currency, subtotal: priced.subtotal, shipping: priced.shipping, total: priced.total,
        items: priced.lines, customer_name: name, customer_email: email, customer_phone: phone, method, address, note, linked_order: linked,
      }),
    });

    const cur = priced.currency.toLowerCase();
    const line_items = priced.lines.map((l) => ({
      quantity: l.qty,
      price_data: {
        currency: cur, unit_amount: l.unit,
        product_data: {
          name: l.name,
          description: [l.artist, l.opt ? `Size ${l.opt}` : ""].filter(Boolean).join(" · "),
          images: [`${base}/${l.img}`],
        },
      },
    }));
    if (priced.shipping > 0) {
      line_items.push({ quantity: 1, price_data: { currency: cur, unit_amount: priced.shipping, product_data: { name: "Delivery in Singapore", description: "Islandwide delivery", images: [] as string[] } } });
    }

    const session = await stripePost("checkout/sessions", {
      mode: "payment",
      customer_email: email,
      client_reference_id: number,
      line_items,
      metadata: { order_id: order.id, order_number: number },
      payment_intent_data: { description: `Yang Editions order ${number}`, metadata: { order_number: number } },
      success_url: `${base}/thanks.html?order=${number}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/checkout.html?cancelled=1`,
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60,   // the payment page stays open for an hour
    }, secret, `checkout-${order.id}`);

    await db(`orders?id=eq.${order.id}`, { method: "PATCH", body: JSON.stringify({ stripe_session_id: session.id }) });
    return json(req, 200, { url: session.url, order: number, currency: priced.currency, total: priced.total, remaining: priced.otherCurrencies });
  } catch (e) {
    if (e instanceof OrderError) return json(req, 400, { error: e.message });
    console.error("create-checkout failed:", e);
    return json(req, 500, { error: "We could not start the payment. Please try again, or contact us." });
  }
});
