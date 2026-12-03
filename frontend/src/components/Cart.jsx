export default function Cart({ lines, total, change, close, pay, budget, setBudget }) {
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/40" onClick={close}>
      <aside className="glass flex h-full w-full max-w-sm flex-col gap-3 p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg">Your basket</h2>
          <button className="btn" onClick={close}>Close</button>
        </div>
        <ul className="flex-1 space-y-2 overflow-y-auto">
          {lines.length === 0 && <li className="text-sm text-white/70">Empty. Walk to a shelf and pick something up.</li>}
          {lines.map((l) => (
            <li key={l.id} className="flex items-center gap-2 text-sm">
              <span className="text-xl">{l.emoji}</span>
              <span className="flex-1">{l.name}<br /><span className="text-white/60">৳{l.price} / {l.unit}</span></span>
              <button className="btn !px-3" onClick={() => change(l.id, -1)}>−</button>
              <span className="w-5 text-center">{l.qty}</span>
              <button className="btn !px-3" onClick={() => change(l.id, 1)}>+</button>
            </li>
          ))}
        </ul>
        <label className="text-xs text-white/70">My budget in ৳ (private, stays on this device)
          <input className="input mt-1" inputMode="numeric" placeholder="optional" value={budget} onChange={(e) => setBudget(e.target.value.replace(/\D/g, ""))} />
        </label>
        {budget && <p className={`text-sm ${total > Number(budget) ? "text-rose-200" : "text-emerald-200"}`}>{total > Number(budget) ? `Over budget by ৳${(total - Number(budget)).toFixed(2)}` : `৳${(Number(budget) - total).toFixed(2)} left`}</p>}
        <p className="text-right text-lg">Total ৳{total.toFixed(2)}</p>
        <button className="btn primary" disabled={!lines.length} onClick={pay}>Go to the cashier</button>
      </aside>
    </div>
  );
}
