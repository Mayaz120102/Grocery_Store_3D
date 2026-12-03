const BASE = import.meta.env.VITE_API_URL || "/api";

async function req(path, opts = {}) {
  const r = await fetch(BASE + path, { headers: { "Content-Type": "application/json" }, ...opts });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(typeof e.detail === "string" ? e.detail : "Please check the details you entered");
  }
  return r.json();
}

export const api = {
  products: (q = "") => req(`/products?q=${encodeURIComponent(q)}`),
  status: () => req("/store/status"),
  config: () => req("/store/config"),
  verify: (u) => req(`/members/verify/${encodeURIComponent(u)}`),
  register: (b) => req("/members/register", { method: "POST", body: JSON.stringify(b) }),
  order: (b) => req("/orders", { method: "POST", body: JSON.stringify(b) }),
};
