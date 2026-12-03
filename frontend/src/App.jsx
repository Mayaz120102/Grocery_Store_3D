import { useEffect, useState } from "react";
import { api } from "./api";
import Store from "./components/Store";
import Store3D from "./components/Store3D";
import Cart from "./components/Cart";
import Checkout from "./components/Checkout";
import MapEntry from "./components/MapEntry";

export default function App() {
  const [view, setView] = useState("store");
  const [lite, setLite] = useState(false);
  const [products, setProducts] = useState([]);
  const [status, setStatus] = useState(null);
  const [cart, setCart] = useState({});
  const [member, setMember] = useState(null);
  // The budget never leaves this browser: it is not sent to the server.
  const [budget, setBudgetState] = useState(() => { try { return localStorage.getItem("budget") || ""; } catch { return ""; } });
  const setBudget = (v) => { setBudgetState(v); try { localStorage.setItem("budget", v); } catch {} };
  const [cartOpen, setCartOpen] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.products(), api.status()])
      .then(([p, s]) => { setProducts(p); setStatus(s); })
      .catch(() => setError("Can't reach the store server. Is the backend running?"));
  }, []);

  const change = (id, d) => setCart((c) => {
    const q = (c[id] || 0) + d, n = { ...c };
    if (q <= 0) delete n[id]; else n[id] = Math.min(q, 20);
    return n;
  });
  const lines = products.filter((p) => cart[p.id]).map((p) => ({ ...p, qty: cart[p.id] }));
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const open = status?.open;
  const in3d = view === "store" && !lite;

  return (
    <>
      <div className="blob a" /><div className="blob b" /><div className="blob c" />
      <header className="glass sticky top-2 z-20 mx-2 mt-2 flex flex-wrap items-center gap-2 rounded-2xl px-4 py-2 sm:mx-4">
        <h1 className="mr-auto font-display text-xl">Walk-in Grocery</h1>
        {status && <span className={`rounded-full px-3 py-1 text-xs font-medium ${open ? "bg-emerald-400/30" : "bg-rose-400/30"}`}>{open ? `Open until ${status.closes}:00` : `Closed · opens ${status.opens}:00`}</span>}
        <button className="btn" onClick={() => setLite(!lite)}>{lite ? "3D mode" : "Lite 2D mode"}</button>
        <button className="btn" onClick={() => setView(view === "store" ? "map" : "store")}>{view === "store" ? "Find the store" : "Back inside"}</button>
        <button className="btn primary" onClick={() => setCartOpen(true)}>Cart ({count})</button>
      </header>
      {error && <p className="glass mx-4 mt-4 rounded-xl p-3 text-sm">{error}</p>}
      <main className="mx-auto max-w-6xl p-2 sm:p-4">
        <div className={in3d ? "" : "hidden"}>
          <Store3D active={in3d} products={products} cart={cart} change={change} open={open} hasItems={count > 0} onCheckout={() => setCheckout(true)} onMember={setMember} />
        </div>
        {view === "store" && lite && <Store products={products} cart={cart} change={change} open={open} hasItems={count > 0} onCheckout={() => setCheckout(true)} />}
        {view === "map" && <MapEntry open={open} />}
      </main>
      {cartOpen && <Cart budget={budget} setBudget={setBudget} lines={lines} total={total} change={change} close={() => setCartOpen(false)} pay={() => { setCartOpen(false); setCheckout(true); }} />}
      {checkout && <Checkout lines={lines} total={total} open={open} initialMember={member} close={() => setCheckout(false)} done={() => setCart({})} />}
    </>
  );
}
