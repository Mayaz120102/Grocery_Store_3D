import { useState } from "react";
import { api } from "../api";

// The cashier asks: member? -> name + phone -> how to pay.
export default function Checkout({ lines, total, open, close, done, initialMember }) {
  const [step, setStep] = useState(initialMember ? "guest" : "member");
  const [member, setMember] = useState(initialMember || null);
  const [username, setUsername] = useState("");
  const [f, setF] = useState({ name: "", phone: "", full_name: "", password: "", username: "" });
  const [pay, setPay] = useState("cash");
  const [err, setErr] = useState("");
  const [result, setResult] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const run = (fn) => async (e) => { e?.preventDefault(); setErr(""); try { await fn(); } catch (x) { setErr(x.message); } };

  const verify = run(async () => { const m = await api.verify(username.trim().toLowerCase()); setMember(m); setStep("guest"); });
  const register = run(async () => {
    const m = await api.register({ username: f.username.toLowerCase(), full_name: f.full_name, phone: f.phone, password: f.password });
    setMember(m); setF({ ...f, name: f.full_name }); setStep("guest");
  });
  const place = run(async () => {
    const o = await api.order({
      customer_name: f.name, phone: f.phone, member_username: member?.username || null, payment_method: pay,
      items: lines.map((l) => ({ product_id: l.id, qty: l.qty })),
    });
    setResult(o); done(); setStep("done");
  });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" onClick={close}>
      <div className="glass w-full max-w-md space-y-3 rounded-3xl p-5" onClick={(e) => e.stopPropagation()}>
        <p className="font-medium">👩‍💼 Sam, cashier · Total ৳{total.toFixed(2)}</p>
        {!open && <p className="rounded-xl bg-rose-500/30 p-2 text-sm">We're closed right now, so orders can't be placed.</p>}

        {step === "member" && (<>
          <p className="text-sm">Hi there! Are you one of our members?</p>
          <form onSubmit={verify} className="flex gap-2">
            <input className="input" placeholder="Tell me your username" value={username} onChange={(e) => setUsername(e.target.value)} />
            <button className="btn primary">Verify</button>
          </form>
          <div className="flex gap-2">
            <button className="btn flex-1" onClick={() => setStep("guest")}>No, continue as guest</button>
            <button className="btn flex-1" onClick={() => setStep("join")}>Become a member</button>
          </div>
        </>)}

        {step === "join" && (
          <form onSubmit={register} className="space-y-2">
            <input className="input" placeholder="Full name" value={f.full_name} onChange={set("full_name")} />
            <input className="input" placeholder="Username (a–z, 0–9, _)" value={f.username} onChange={set("username")} />
            <input className="input" inputMode="tel" placeholder="Phone number" value={f.phone} onChange={set("phone")} />
            <input className="input" type="password" placeholder="Password (8+ characters)" value={f.password} onChange={set("password")} />
            <button className="btn primary w-full">Create membership</button>
          </form>
        )}

        {step === "guest" && (
          <form onSubmit={(e) => { e.preventDefault(); setStep("pay"); }} className="space-y-2">
            {member && <p className="text-sm">Welcome back, {member.first_name}! You have {member.points} points.</p>}
            <input className="input" required minLength={2} placeholder="Your name" value={f.name} onChange={set("name")} />
            <input className="input" required inputMode="tel" placeholder="Phone number" value={f.phone} onChange={set("phone")} />
            <button className="btn primary w-full">Continue</button>
          </form>
        )}

        {step === "pay" && (<>
          <p className="text-sm">How would you like to pay?</p>
          {[["cash", "Cash at the counter"], ["stripe", "Card (Stripe)"]].map(([v, l]) => (
            <label key={v} className="flex items-center gap-2 text-sm"><input type="radio" checked={pay === v} onChange={() => setPay(v)} /> {l}</label>
          ))}
          <button className="btn primary w-full" disabled={!open} onClick={place}>Place order</button>
        </>)}

        {step === "done" && result && (<>
          <p className="text-sm">Thank you, {f.name}! Order #{result.id} is placed. {result.payment_method === "cash" ? "Please pay at the counter." : "Card payment is created and waiting for confirmation."}</p>
          <button className="btn primary w-full" onClick={close}>Back to the store</button>
        </>)}

        {err && <p className="text-sm text-rose-200" role="alert">{err}</p>}
        {step !== "done" && <button className="btn w-full" onClick={close}>Keep shopping</button>}
      </div>
    </div>
  );
}
