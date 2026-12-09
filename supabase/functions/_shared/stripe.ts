// A minimal Stripe client for Deno: form-encoded REST calls and webhook signature checks. No SDK needed.

/** Flatten nested params into Stripe's bracket form: { a: { b: [1] } } -> a[b][0]=1 */
export function formEncode(obj: Record<string, unknown>, prefix = "", out = new URLSearchParams()): URLSearchParams {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") formEncode(v as Record<string, unknown>, key, out);
    else out.append(key, String(v));
  }
  return out;
}

// Stripe's address. STRIPE_API_BASE exists only so the dry-run test can point at a stand-in; never set it in production.
const API = (Deno.env.get("STRIPE_API_BASE") || "https://api.stripe.com").replace(/\/+$/, "");

export async function stripePost(path: string, params: Record<string, unknown>, secretKey: string, idempotencyKey?: string) {
  const res = await fetch(`${API}/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: formEncode(params),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Stripe ${path} ${res.status}: ${body?.error?.message || "unknown error"}`);
  return body;
}

export async function stripeGet(path: string, secretKey: string) {
  const res = await fetch(`${API}/v1/${path}`, { headers: { Authorization: `Bearer ${secretKey}` } });
  const body = await res.json();
  if (!res.ok) throw new Error(`Stripe ${path} ${res.status}: ${body?.error?.message || "unknown error"}`);
  return body;
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hmacSha256(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}

/** Constant-time string comparison. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Check a Stripe-Signature header against the raw request body.
 * Returns true only if a v1 signature matches and the timestamp is within the tolerance.
 */
export async function verifyStripeSignature(rawBody: string, header: string | null, secret: string, toleranceSeconds = 300, now = Date.now()): Promise<boolean> {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.trim().split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || sigs.length === 0) return false;
  if (Math.abs(now / 1000 - Number(t)) > toleranceSeconds) return false;
  const expected = await hmacSha256(secret, `${t}.${rawBody}`);
  return sigs.some((s) => safeEqual(s, expected));
}

/** Build a Stripe-Signature header for a payload (used by the tests). */
export async function signForTest(rawBody: string, secret: string, t = Math.floor(Date.now() / 1000)): Promise<string> {
  return `t=${t},v1=${await hmacSha256(secret, `${t}.${rawBody}`)}`;
}
