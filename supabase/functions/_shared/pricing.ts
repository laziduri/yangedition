// Pricing rules for an order, computed on the server from the catalog. Pure functions: no network, no secrets.
import catalog from "./catalog.json" with { type: "json" };

export type CartLine = { id: number; opt?: string; qty: number };
export type PricedLine = { id: number; name: string; artist: string; opt: string; qty: number; unit: number; cur: string; img: string };
export type Priced = {
  currency: string;          // the currency this payment is in
  lines: PricedLine[];       // only the lines priced in that currency
  subtotal: number;          // minor units (cents)
  shipping: number;          // minor units
  total: number;             // minor units
  otherCurrencies: string[]; // currencies in the cart that this payment does not cover
};

type Product = { name: string; artist: string; price: number; cur: string; opts: string[] | null; img: string };
const PRODUCTS = catalog.products as unknown as Record<string, Product>;
const SHIP = catalog.shipping as { SGD: number; USD: number; freeOverSGD: number; usdToSgd: number };

export class OrderError extends Error {}

/** Validate the cart against the catalog and price the part of it that is in `currency`. */
export function priceCart(cart: CartLine[], currency: string, method: "collect" | "deliver", shippingAlreadyPaid = false): Priced {
  if (!Array.isArray(cart) || cart.length === 0) throw new OrderError("Your bag is empty.");
  if (cart.length > 60) throw new OrderError("Too many lines in one order.");

  const all: PricedLine[] = cart.map((l) => {
    const p = PRODUCTS[String(l.id)];
    if (!p) throw new OrderError(`Piece ${l.id} is no longer in the shop.`);
    const qty = Math.floor(Number(l.qty));
    if (!(qty >= 1 && qty <= 20)) throw new OrderError(`Check the quantity of ${p.name}.`);
    const opt = (l.opt || "").trim();
    if (p.opts && !p.opts.includes(opt)) throw new OrderError(`Choose a size for ${p.name}.`);
    if (!p.opts && opt) throw new OrderError(`${p.name} has no size options.`);
    return { id: Number(l.id), name: p.name, artist: p.artist, opt, qty, unit: Math.round(p.price * 100), cur: p.cur, img: p.img };
  });

  const currencies = [...new Set(all.map((l) => l.cur))];
  if (!currencies.includes(currency)) throw new OrderError(`Nothing in your bag is priced in ${currency}.`);
  const lines = all.filter((l) => l.cur === currency);
  const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);

  // Delivery: free for collection, free once the whole bag is worth the threshold, otherwise one flat fee.
  // In a bag with both currencies the fee rides on the Singapore-dollar payment, so it is never charged twice.
  const sgdValue = all.reduce((s, l) => s + (l.unit * l.qty / 100) * (l.cur === "USD" ? SHIP.usdToSgd : 1), 0);
  const feeCurrency = currencies.includes("SGD") ? "SGD" : currency;
  let shipping = 0;
  if (method === "deliver" && !shippingAlreadyPaid && sgdValue < SHIP.freeOverSGD && currency === feeCurrency) {
    shipping = Math.round((currency === "USD" ? SHIP.USD : SHIP.SGD) * 100);
  }
  return { currency, lines, subtotal, shipping, total: subtotal + shipping, otherCurrencies: currencies.filter((c) => c !== currency) };
}

/** YE-XXXXXXXX: short, unambiguous, safe to read out over the phone. */
export function orderNumber(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return "YE-" + [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}
