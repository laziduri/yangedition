// Run with:  deno test supabase/functions/_shared/checks_test.ts
// Covers the two things that must never be wrong: what a customer is charged, and which webhook messages are trusted.
import { assert, assertEquals, assertThrows } from "jsr:@std/assert@1";
import { OrderError, orderNumber, priceCart } from "./pricing.ts";
import { formEncode, signForTest, verifyStripeSignature } from "./stripe.ts";

Deno.test("prices come from the catalog, in cents", () => {
  const p = priceCart([{ id: 52, qty: 2 }], "SGD", "collect");     // King Alphonso mug, S$100
  assertEquals(p.subtotal, 20000); assertEquals(p.shipping, 0); assertEquals(p.total, 20000);
  assertEquals(p.lines[0].name.includes("King Alphonso"), true);
});

Deno.test("delivery fee applies under the threshold and is free above it", () => {
  assertEquals(priceCart([{ id: 61, qty: 1 }], "SGD", "deliver").shipping, 1200);                  // S$15 sticker
  assertEquals(priceCart([{ id: 13, opt: "L", qty: 1 }], "SGD", "deliver").shipping, 0);           // S$660 jacket
  assertEquals(priceCart([{ id: 61, qty: 1 }], "SGD", "collect").shipping, 0);
});

Deno.test("a US-dollar-only bag pays its delivery fee in US dollars", () => {
  const p = priceCart([{ id: 84, qty: 1 }], "USD", "deliver");     // US$120 key ring, about S$156
  assertEquals(p.currency, "USD"); assertEquals(p.subtotal, 12000); assertEquals(p.shipping, 1000);
});

Deno.test("a two-currency bag is charged delivery once, on the Singapore-dollar payment", () => {
  const cart = [{ id: 61, qty: 1 }, { id: 84, qty: 1 }];            // S$15 + US$120, about S$171 in all
  const sgd = priceCart(cart, "SGD", "deliver"), usd = priceCart(cart, "USD", "deliver");
  assertEquals(sgd.shipping, 1200); assertEquals(usd.shipping, 0);
  assertEquals(sgd.lines.length, 1); assertEquals(usd.lines.length, 1); assertEquals(sgd.otherCurrencies, ["USD"]);
});

Deno.test("the second payment of a split bag does not pay delivery again", () => {
  assertEquals(priceCart([{ id: 84, qty: 1 }], "USD", "deliver", true).shipping, 0);
});

Deno.test("bad carts are refused", () => {
  assertThrows(() => priceCart([], "SGD", "collect"), OrderError);
  assertThrows(() => priceCart([{ id: 9999, qty: 1 }], "SGD", "collect"), OrderError);              // unknown piece
  assertThrows(() => priceCart([{ id: 52, qty: 0 }], "SGD", "collect"), OrderError);
  assertThrows(() => priceCart([{ id: 52, qty: 500 }], "SGD", "collect"), OrderError);
  assertThrows(() => priceCart([{ id: 1, qty: 1 }], "SGD", "collect"), OrderError);                 // T-shirt with no size
  assertThrows(() => priceCart([{ id: 1, opt: "XXXL", qty: 1 }], "SGD", "collect"), OrderError);    // a size it does not come in
  assertThrows(() => priceCart([{ id: 52, qty: 1 }], "USD", "collect"), OrderError);                // nothing in that currency
});

Deno.test("order numbers are well formed", () => {
  for (let i = 0; i < 50; i++) assert(/^YE-[A-Z2-9]{8}$/.test(orderNumber()));
});

Deno.test("Stripe form encoding uses bracket keys", () => {
  const s = formEncode({ mode: "payment", line_items: [{ quantity: 2, price_data: { currency: "sgd", product_data: { name: "Mug" } } }] }).toString();
  assert(s.includes("mode=payment"));
  assert(decodeURIComponent(s).includes("line_items[0][price_data][product_data][name]=Mug"));
});

Deno.test("webhook signatures: genuine accepted; forged, altered and stale refused", async () => {
  const secret = "whsec_test_secret", body = JSON.stringify({ type: "checkout.session.completed" });
  const good = await signForTest(body, secret);
  assert(await verifyStripeSignature(body, good, secret));
  assertEquals(await verifyStripeSignature(body + " ", good, secret), false);                        // body changed
  assertEquals(await verifyStripeSignature(body, good, "whsec_other"), false);                       // wrong secret
  assertEquals(await verifyStripeSignature(body, null, secret), false);                              // no header
  assertEquals(await verifyStripeSignature(body, "t=1,v1=deadbeef", secret), false);                 // nonsense
  const old = await signForTest(body, secret, Math.floor(Date.now() / 1000) - 3600);
  assertEquals(await verifyStripeSignature(body, old, secret), false);                               // an hour old: replay refused
});
