import { useEffect, useRef, useState } from "react";
import { api } from "../api";

const W = 20, H = 12, T = 40;
const SECTIONS = [
  { id: "produce", label: "Fresh produce", emoji: "🥬", x: 2, y: 2, w: 4, h: 2, color: "#34d399" },
  { id: "dairy", label: "Dairy", emoji: "🥛", x: 8, y: 2, w: 4, h: 2, color: "#7dd3fc" },
  { id: "bakery", label: "Bakery", emoji: "🍞", x: 14, y: 2, w: 4, h: 2, color: "#fbbf24" },
  { id: "snacks", label: "Snacks", emoji: "🍫", x: 2, y: 6, w: 4, h: 2, color: "#fb923c" },
  { id: "drinks", label: "Drinks", emoji: "🧃", x: 8, y: 6, w: 4, h: 2, color: "#a78bfa" },
  { id: "household", label: "Household", emoji: "🧼", x: 14, y: 6, w: 4, h: 2, color: "#f472b6" },
];
const COUNTER = { x: 15, y: 10, w: 4, h: 1 };
const OBST = [...SECTIONS, COUNTER];
const GUIDE = { x: 8, y: 10 }, CASHIER = { x: 17, y: 9 };
const blocked = (x, y) => x < 0 || y < 0 || x >= W || y >= H || OBST.some((o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h);

function bfs(from, to) {
  const key = (p) => p.x + "," + p.y, prev = { [key(from)]: null }, q = [from];
  while (q.length) {
    const c = q.shift();
    if (c.x === to.x && c.y === to.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { x: c.x + dx, y: c.y + dy };
      if (blocked(n.x, n.y) || key(n) in prev) continue;
      prev[key(n)] = c; q.push(n);
    }
  }
  if (!(key(to) in prev)) return [];
  const path = []; let c = to;
  while (c && key(c) !== key(from)) { path.unshift(c); c = prev[key(c)]; }
  return path;
}

export default function Store({ products, cart, change, open, hasItems, onCheckout }) {
  const [pos, setPos] = useState({ x: 9, y: 11 });
  const [path, setPath] = useState([]);
  const [talk, setTalk] = useState({ mode: "greet" });
  const [hint, setHint] = useState(null); // highlighted section id
  const [query, setQuery] = useState("");
  const [wantPay, setWantPay] = useState(false);
  const svg = useRef(null);

  useEffect(() => {
    if (!path.length) return;
    const t = setTimeout(() => { setPos(path[0]); setPath((p) => p.slice(1)); }, 120);
    return () => clearTimeout(t);
  }, [path]);

  useEffect(() => {
    if (wantPay && !path.length && pos.x >= 15 && pos.y >= 9) { setWantPay(false); onCheckout(); }
  }, [wantPay, path, pos]);

  useEffect(() => {
    const onKey = (e) => {
      const d = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] }[e.key];
      if (!d || e.target.tagName === "INPUT") return;
      e.preventDefault(); setPath([]);
      setPos((p) => (blocked(p.x + d[0], p.y + d[1]) ? p : { x: p.x + d[0], y: p.y + d[1] }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const goTo = (x, y) => setPath(bfs(pos, { x, y }));
  const near = SECTIONS.find((s) => pos.x >= s.x - 1 && pos.x <= s.x + s.w && pos.y >= s.y - 1 && pos.y <= s.y + s.h && !blocked(pos.x, pos.y));
  const onTap = (e) => {
    const r = svg.current.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * W), y = Math.floor(((e.clientY - r.top) / r.height) * H);
    if (!blocked(x, y)) { setHint(null); goTo(x, y); }
  };

  const askGuide = async (e) => {
    e.preventDefault();
    const res = await api.products(query.trim());
    if (!res.length) return setTalk({ mode: "msg", text: `Sorry, we don't stock "${query}". Try another word?` });
    const s = SECTIONS.find((x) => x.id === res[0].section);
    setHint(s.id); goTo(s.x + Math.floor(s.w / 2), s.y + s.h);
    setTalk({ mode: "msg", text: `${res[0].name} is in ${s.label}. Follow me.` });
  };
  const toCashier = () => { setWantPay(true); goTo(16, 9); };

  return (
    <div className="grid gap-3 md:grid-cols-[1fr_280px]">
      <section className="glass relative overflow-hidden rounded-3xl p-2">
        <svg ref={svg} viewBox={`0 0 ${W * T} ${H * T}`} className="w-full touch-manipulation rounded-2xl" onClick={onTap}
          style={{ background: "rgba(255,255,255,.06)" }} role="img" aria-label="Store floor plan. Tap a spot to walk there, or use arrow keys.">
          {Array.from({ length: W * H }, (_, i) => <rect key={i} x={(i % W) * T} y={Math.floor(i / W) * T} width={T} height={T} fill="none" stroke="rgba(255,255,255,.05)" />)}
          <rect x={8 * T} y={H * T - 6} width={2 * T} height={6} fill="#fff" opacity=".7" />
          <text x={9 * T} y={H * T - 12} textAnchor="middle" fontSize="12" fill="#fff" opacity=".7">Entrance</text>
          {SECTIONS.map((s) => (
            <g key={s.id}>
              <rect x={s.x * T} y={s.y * T} width={s.w * T} height={s.h * T} rx="14" fill={s.color} opacity={hint === s.id ? 0.95 : 0.45} stroke="#fff" strokeOpacity=".6" strokeWidth={hint === s.id ? 3 : 1} />
              <text x={(s.x + s.w / 2) * T} y={(s.y + 0.8) * T} textAnchor="middle" fontSize="26">{s.emoji}</text>
              <text x={(s.x + s.w / 2) * T} y={(s.y + 1.5) * T} textAnchor="middle" fontSize="13" fill="#fff" fontWeight="600">{s.label}</text>
            </g>
          ))}
          <rect x={COUNTER.x * T} y={COUNTER.y * T} width={COUNTER.w * T} height={T} rx="10" fill="#f2994a" opacity=".8" />
          <text x={(COUNTER.x + 2) * T} y={(COUNTER.y + 0.65) * T} textAnchor="middle" fontSize="13" fill="#1b1205" fontWeight="600">Cashier</text>
          <text x={GUIDE.x * T + T / 2} y={GUIDE.y * T + 30} textAnchor="middle" fontSize="30" onClick={(e) => { e.stopPropagation(); setTalk({ mode: "greet" }); }} style={{ cursor: "pointer" }}>🧑‍💼</text>
          <text x={CASHIER.x * T + T / 2} y={CASHIER.y * T + 30} textAnchor="middle" fontSize="30" onClick={(e) => { e.stopPropagation(); toCashier(); }} style={{ cursor: "pointer" }}>👩‍💼</text>
          <g style={{ transform: `translate(${pos.x * T}px, ${pos.y * T}px)`, transition: "transform .12s linear" }}>
            <circle cx={T / 2} cy={T / 2} r="17" fill="#fff" opacity=".25" />
            <text x={T / 2} y={T / 2 + 10} textAnchor="middle" fontSize="28">🧍</text>
          </g>
        </svg>

        {talk && (
          <div className="glass absolute left-4 right-4 top-4 max-w-sm rounded-2xl p-3 text-sm sm:left-6 sm:top-6">
            <p className="mb-2 font-medium">Rina, store guide</p>
            {talk.mode === "greet" && (<>
              <p>Welcome in! Want me to help you find something, or would you rather look around?</p>
              <div className="mt-2 flex gap-2">
                <button className="btn primary" onClick={() => setTalk({ mode: "ask" })}>Help me find something</button>
                <button className="btn" onClick={() => setTalk(null)}>I'll look around</button>
              </div>
            </>)}
            {talk.mode === "ask" && (
              <form onSubmit={askGuide} className="flex gap-2">
                <input className="input" autoFocus placeholder="What are you looking for?" value={query} onChange={(e) => setQuery(e.target.value)} />
                <button className="btn primary">Go</button>
              </form>
            )}
            {talk.mode === "msg" && (<>
              <p>{talk.text}</p>
              <button className="btn mt-2" onClick={() => setTalk(null)}>Thanks</button>
            </>)}
          </div>
        )}
        {!open && open !== undefined && <p className="absolute bottom-4 left-4 rounded-xl bg-rose-500/40 px-3 py-1 text-xs">Store is closed: you can browse, but checkout is paused.</p>}
      </section>

      <aside className="glass rounded-3xl p-3">
        {near ? (<>
          <h2 className="font-display text-lg">{near.emoji} {near.label}</h2>
          <ul className="mt-2 space-y-2">
            {products.filter((p) => p.section === near.id).map((p) => (
              <li key={p.id} className="flex items-center gap-2 text-sm">
                <span className="text-xl">{p.emoji}</span>
                <span className="flex-1">{p.name}<br /><span className="text-white/60">৳{p.price} / {p.unit}</span></span>
                {cart[p.id] > 0 && <span>{cart[p.id]}</span>}
                <button className="btn !px-3" aria-label={`Add ${p.name}`} onClick={() => change(p.id, 1)}>+</button>
              </li>
            ))}
          </ul>
        </>) : (
          <div className="space-y-2 text-sm text-white/80">
            <p className="font-display text-lg text-white">Walk to a shelf</p>
            <p>Tap the floor, or use the arrow keys or WASD. Stand beside a shelf to see what's on it.</p>
            <button className="btn w-full" onClick={() => setTalk({ mode: "ask" })}>Ask Rina to guide me</button>
          </div>
        )}
        <button className="btn primary mt-4 w-full" disabled={!hasItems} onClick={toCashier}>Walk to the cashier</button>
      </aside>
    </div>
  );
}
