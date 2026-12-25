// A stand-in for api.paynow.gg: one store, customers by UUID, checkouts that remember what they
// were opened with.

export interface Checkout {
  customer_id: string;
  lines: { product_id: string; quantity: number }[];
  metadata: { purchase: string };
  return_url: string;
}

export const paynowApi = {
  live: true,
  /** When set, every call is answered with this status. */
  down: null as number | null,
  checkoutUrl: "https://checkout.paynow.gg/?token=t",
  customers: new Map<string, string>(),
  checkouts: [] as Checkout[],
  /** The Authorization header of each Management API call. */
  keys: [] as (string | null)[],
  reset() {
    this.live = true;
    this.down = null;
    this.checkoutUrl = "https://checkout.paynow.gg/?token=t";
    this.customers.clear();
    this.checkouts = [];
    this.keys = [];
  },
};

export function answerPaynow(url: URL, init?: RequestInit): Response {
  if (paynowApi.down !== null) return new Response("down", { status: paynowApi.down });
  const headers = new Headers(init?.headers);
  if (url.pathname === "/v1/store") return Response.json({ live_mode: paynowApi.live });
  paynowApi.keys.push(headers.get("authorization"));
  const path = url.pathname.replace("/v1/stores/411486491630370816", "");
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
  if (path === "/customers/lookup") {
    const id = paynowApi.customers.get(url.searchParams.get("minecraft_uuid") ?? "");
    return id ? Response.json({ id }) : new Response("{}", { status: 404 });
  }
  if (path === "/customers") {
    const id = String(700 + paynowApi.customers.size);
    paynowApi.customers.set(body.minecraft_uuid, id);
    return Response.json({ id }, { status: 201 });
  }
  if (path === "/checkouts") {
    paynowApi.checkouts.push(body);
    return Response.json({ id: "900", token: "t", url: paynowApi.checkoutUrl });
  }
  throw new Error(`unexpected PayNow call in tests: ${url}`);
}
