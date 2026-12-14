"use client";
import { useCallback, useEffect, useState } from "react";
import { api, btn2Cls, btnCls, Card, type Carrier, EQUIPMENT, inputCls, ScoreBar, STATES, TierBadge } from "./shared";
import { CarrierDetail } from "./Carriers";

type Load = {
  id: number; reference: string | null; originCity: string | null; originState: string; destCity: string | null; destState: string;
  equipment: string | null; rate: number | null; pickupDate: string | null; status: string; carrierId: number | null; carrierName: string | null;
};

export default function Loads() {
  const [loads, setLoads] = useState<Load[]>([]);
  const [sel, setSel] = useState<Load | null>(null);
  const [matches, setMatches] = useState<Carrier[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [form, setForm] = useState({ reference: "", originCity: "", originState: "TX", destCity: "", destState: "GA", equipment: "dry_van", rate: "", pickupDate: "" });
  const [err, setErr] = useState("");

  const load = useCallback(() => api<{ items: Load[] }>("/api/loads").then((r) => setLoads(r.items)).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!sel) return setMatches([]);
    const p = new URLSearchParams({ originState: sel.originState, destState: sel.destState });
    if (sel.equipment) p.set("equipment", sel.equipment);
    api<{ items: Carrier[] }>(`/api/loads/match?${p}`).then((r) => setMatches(r.items)).catch(() => {});
  }, [sel]);

  const create = async () => {
    setErr("");
    try {
      const l = await api<Load>("/api/loads", { method: "POST", body: JSON.stringify({ ...form, rate: form.rate ? Number(form.rate) : null, equipment: form.equipment || null }) });
      await load();
      setSel({ ...l, carrierName: null });
    } catch (e) { setErr((e as Error).message); }
  };
  const assign = async (carrierId: number | null) => {
    if (!sel) return;
    const l = await api<Load>(`/api/loads/${sel.id}`, { method: "PATCH", body: JSON.stringify({ carrierId }) });
    const name = matches.find((m) => m.id === carrierId)?.legalName ?? null;
    setSel({ ...l, carrierName: name });
    load();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-2">
        <Card title="New load">
          <div className="grid grid-cols-2 gap-2">
            <input className={`${inputCls} col-span-2`} placeholder="Reference / PO (optional)" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
            <input className={inputCls} placeholder="Origin city" value={form.originCity} onChange={(e) => setForm({ ...form, originCity: e.target.value })} />
            <select className={inputCls} value={form.originState} onChange={(e) => setForm({ ...form, originState: e.target.value })}>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
            <input className={inputCls} placeholder="Destination city" value={form.destCity} onChange={(e) => setForm({ ...form, destCity: e.target.value })} />
            <select className={inputCls} value={form.destState} onChange={(e) => setForm({ ...form, destState: e.target.value })}>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
            <select className={inputCls} value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })}>
              <option value="">Any equipment</option>{EQUIPMENT.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
            </select>
            <input className={inputCls} type="number" placeholder="Rate $" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} />
            <input className={`${inputCls} col-span-2`} type="date" value={form.pickupDate} onChange={(e) => setForm({ ...form, pickupDate: e.target.value })} />
          </div>
          {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
          <button className={`${btnCls} mt-3`} onClick={create}>Create &amp; find carriers</button>
        </Card>
        <Card title="Loads">
          <ul className="divide-y divide-slate-100 text-sm">
            {loads.map((l) => (
              <li key={l.id} className={`flex cursor-pointer items-center justify-between gap-2 py-2 ${sel?.id === l.id ? "font-semibold" : ""}`} onClick={() => setSel(l)}>
                <span>{l.originCity || l.originState} → {l.destCity || l.destState}<span className="ml-2 text-xs font-normal text-slate-500">{l.equipment?.replace("_", " ")}{l.rate ? ` · $${l.rate}` : ""}</span></span>
                <span className={`text-xs ${l.status === "assigned" ? "text-emerald-600" : "text-slate-500"}`}>{l.carrierName ?? l.status}</span>
              </li>
            ))}
            {loads.length === 0 && <li className="py-4 text-center text-slate-500">No loads yet.</li>}
          </ul>
        </Card>
      </div>

      <div className="lg:col-span-3">
        <Card title={sel ? `Ranked carriers — ${sel.originState} → ${sel.destState}${sel.equipment ? ` · ${sel.equipment.replace("_", " ")}` : ""}` : "Ranked carriers"}
          right={sel?.carrierId ? <button className={btn2Cls} onClick={() => assign(null)}>Unassign ({sel.carrierName})</button> : undefined}>
          {!sel ? <p className="py-10 text-center text-sm text-slate-500">Create or select a load to see who to call first.</p> : (
            <ul className="divide-y divide-slate-100">
              {matches.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1 cursor-pointer" onClick={() => setOpen(c.id)}>
                    <div className="truncate text-sm font-medium">{c.legalName}</div>
                    <div className="text-xs text-slate-500">{[c.city, c.state].filter(Boolean).join(", ")} · {c.fleetSize} trucks{c.laneNote ? ` · ${c.laneNote}` : ""} · via {c.bestChannel}</div>
                  </div>
                  <ScoreBar score={c.score} />
                  <TierBadge tier={c.tier} />
                  <button className={btn2Cls} disabled={sel.carrierId === c.id} onClick={() => assign(c.id)}>{sel.carrierId === c.id ? "Assigned" : "Assign"}</button>
                </li>
              ))}
              {matches.length === 0 && <li className="py-6 text-center text-sm text-slate-500">No contactable carriers match yet. Harvest more carriers.</li>}
            </ul>
          )}
        </Card>
      </div>
      {open !== null && <CarrierDetail id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
