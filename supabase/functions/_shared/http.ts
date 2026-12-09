// Shared HTTP helpers: CORS limited to the shop's own addresses, JSON replies, and a tiny database client.

/** The shop's addresses, from the SITE_URLS secret: "https://yangeditions.com,http://localhost:8780". The first is the main one. */
export function siteUrls(): string[] {
  return (Deno.env.get("SITE_URLS") || "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
}

/** The address to send the customer back to: the page they came from if it is one of ours, otherwise the main one. */
export function returnBase(req: Request): string {
  const allowed = siteUrls();
  const origin = (req.headers.get("origin") || "").replace(/\/+$/, "");
  const ref = req.headers.get("referer") || "";
  const match = allowed.find((u) => u === origin || ref.startsWith(u + "/"));
  if (match) {
    // keep a sub-path such as https://name.github.io/yangedition
    const withPath = allowed.find((u) => ref.startsWith(u + "/") && u.length >= match.length);
    return withPath || match;
  }
  if (!allowed.length) throw new Error("SITE_URLS is not set");
  return allowed[0];
}

export function cors(req: Request): Record<string, string> {
  const origin = (req.headers.get("origin") || "").replace(/\/+$/, "");
  const origins = siteUrls().map((u) => new URL(u).origin);
  return {
    "Access-Control-Allow-Origin": origins.includes(origin) ? origin : (origins[0] || "null"),
    "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Vary": "Origin",
  };
}

export function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
}

/** Minimal PostgREST client using the service role, which bypasses row-level security. Only ever used inside functions. */
export async function db(path: string, init: RequestInit & { prefer?: string } = {}) {
  const url = Deno.env.get("SUPABASE_URL")!, key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(init.prefer ? { Prefer: init.prefer } : {}), ...(init.headers || {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`database ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
