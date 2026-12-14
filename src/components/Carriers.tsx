"use client";
import { useCallback, useEffect, useState } from "react";
import { api, btn2Cls, btnCls, type Carrier, EQUIPMENT, inputCls, OUTCOMES, phoneHref, ScoreBar, STATES, TierBadge, TIERS } from "./shared";

type Resp = { items: Carrier[]; total: number; limit: number; offset: number };

export default function Carriers() {
  const [f, setF] = useState({ q: "", tier: "", channel: "", state: "", equipment: "", emailStatus: "" });
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<Resp | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const limit = 50;

  const qs = useCallback(() => {
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));
    return p;
  }, [f]);

  const load = useCallback(() => {
    const p = qs();
    p.set("limit", String(limit));
    p.set("offset", String(offset));
    api<Resp>(`/api/carriers?${p}`).then(setData).catch(() => {});
  }, [qs, offset]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const set = (k: keyof typeof f, v: string) => {
    setOffset(0);
    setF((x) => ({ ...x, [k]: v }));
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-2 md:grid-cols-6">
        <input className={`${inputCls} md:col-span-2`} placeholder="Search name, DOT, MC, phone, email, city…" value={f.q} onChange={(e) => set("q", e.target.value)} />
        <select className={inputCls} value={f.tier} onChange={(e) => set("tier", e.target.value)}>
          <option value="">All tiers</option>
          {Object.entries(TIERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select className={inputCls} value={f.channel} onChange={(e) => set("channel", e.target.value)}>
          <option value="">Any channel</option>
          <option value="phone">Phone</option>
          <option value="email">Email</option>
        </select>
        <select className={inputCls} value={f.state} onChange={(e) => set("state", e.target.value)}>
          <option value="">All states</option>
          {STATES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className={inputCls} value={f.equipment} onChange={(e) => set("equipment", e.target.value)}>
          <option value="">Any equipment</option>
          {EQUIPMENT.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
        </select>
      </div>
      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>{data ? `${data.total.toLocaleString()} carriers` : "Loading…"}</span>
        <div className="flex gap-2">
          <button className={btn2Cls} onClick={() => setAdding(true)}>+ Add carrier</button>
          <a className={btn2Cls} href={`/api/carriers/export?${qs()}`}>Export CSV</a>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Carrier</th><th className="px-3 py-2">Where</th><th className="px-3 py-2">Contact</th>
              <th className="px-3 py-2">Score</th><th className="px-3 py-2">Tier</th><th className="px-3 py-2">Fleet</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((c) => (
              <tr key={c.id} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50" onClick={() => setOpen(c.id)}>
                <td className="px-3 py-2">
                  <div className="font-medium">{c.legalName}</div>
                  <div className="text-xs text-slate-500">DOT {c.dotNumber ?? "—"} {c.mcNumber ? `· ${c.mcNumber}` : ""}</div>
                </td>
                <td className="px-3 py-2 text-slate-600">{[c.city, c.state].filter(Boolean).join(", ") || "—"}</td>
                <td className="px-3 py-2 text-xs">
                  <div className={c.bestChannel === "phone" ? "font-semibold" : "text-slate-500"}>{c.cell || c.phone || "no phone"}</div>
                  <div className={c.bestChannel === "email" ? "font-semibold" : "text-slate-500"}>{c.email || "no email"}</div>
                </td>
                <td className="px-3 py-2"><ScoreBar score={c.score} /></td>
                <td className="px-3 py-2"><TierBadge tier={c.tier} /></td>
                <td className="px-3 py-2 tabular-nums">{c.fleetSize}</td>
              </tr>
            ))}
            {data && data.items.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-10 text-center text-slate-500">No carriers match. Harvest or import some first.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {data && data.total > limit && (
        <div className="flex items-center justify-between text-sm">
          <button className={btn2Cls} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - limit))}>← Prev</button>
          <span className="text-slate-500">{offset + 1}–{Math.min(offset + limit, data.total)} of {data.total.toLocaleString()}</span>
          <button className={btn2Cls} disabled={offset + limit >= data.total} onClick={() => setOffset(offset + limit)}>Next →</button>
        </div>
      )}
      {open !== null && <CarrierDetail id={open} onClose={() => setOpen(null)} onChanged={load} />}
      {adding && <AddCarrier onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
    </div>
  );
}

type Call = { id: number; channel: string; outcome: string; notes: string | null; createdAt: string };

export function CarrierDetail({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged?: () => void }) {
  const [d, setD] = useState<{ carrier: Carrier; calls: Call[] } | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(() => api<{ carrier: Carrier; calls: Call[] }>(`/api/carriers/${id}`).then(setD).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  const log = async (outcome: string, channel = "phone") => {
    setBusy(true);
    try {
      await api("/api/calls", { method: "POST", body: JSON.stringify({ carrierId: id, outcome, channel, notes: notes || null }) });
      setNotes("");
      await load();
      onChanged?.();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const verify = async () => {
    setBusy(true);
    await api(`/api/carriers/${id}/verify`, { method: "POST" }).catch((e) => setErr(e.message));
    await load(); onChanged?.(); setBusy(false);
  };
  const del = async () => {
    if (!confirm("Delete this carrier?")) return;
    await api(`/api/carriers/${id}`, { method: "DELETE" });
    onChanged?.(); onClose();
  };

  const c = d?.carrier;
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40" onClick={onClose}>
      <div className="h-full w-full max-w-xl overflow-y-auto bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        {!c ? <p className="text-sm text-slate-500">{err || "Loading…"}</p> : (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold leading-tight">{c.legalName}</h2>
                {c.dbaName && <div className="text-sm text-slate-500">dba {c.dbaName}</div>}
                <div className="mt-1 text-xs text-slate-500">
                  DOT {c.dotNumber ?? "—"} · {c.mcNumber ?? "no MC"} · {[c.city, c.state, c.zip].filter(Boolean).join(", ")}
                </div>
              </div>
              <button className="text-2xl leading-none text-slate-400 hover:text-slate-700" onClick={onClose} aria-label="Close">×</button>
            </div>

            <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4">
              <div className="text-4xl font-bold tabular-nums">{c.score}</div>
              <div className="space-y-1">
                <TierBadge tier={c.tier} />
                <div className="text-xs text-slate-600">Best channel: <b>{c.bestChannel}</b> · confidence {c.confidence}%</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-sm">
              {c.officer && <div className="col-span-2 text-slate-600">Officer: <b>{c.officer}</b></div>}
              {(c.cell || c.phone) && (
                <div className="col-span-2 flex flex-wrap items-center gap-2">
                  {c.cell && <><a className={btnCls} href={phoneHref(c.cell)}>📞 Call cell {c.cell}</a><a className={btn2Cls} href={`sms:${c.cell}`}>SMS</a></>}
                  {c.phone && <a className={c.cell ? btn2Cls : btnCls} href={phoneHref(c.phone)}>📞 Call {c.phone}</a>}
                </div>
              )}
              {c.email && <div className="col-span-2"><a className={btn2Cls} href={`mailto:${c.email}`}>✉️ {c.email}</a></div>}
              <Info k="Phone class" v={c.phoneType?.replace(/_/g, " ")} />
              <Info k="Email" v={`${c.emailStatus ?? "none"} · MX ${c.emailMx ?? "—"}`} />
              <Info k="USDOT / MC" v={`${c.usdotStatus === "A" ? "Active" : "Inactive"} / ${c.mcStatus === "A" ? "Active" : c.mcStatus ? "Inactive" : "—"}`} />
              <Info k="Fleet / drivers" v={`${c.fleetSize} / ${c.drivers}`} />
              <Info k="MCS-150 filed" v={c.mcs150Date?.slice(0, 8) ?? "—"} />
              <Info k="Equipment" v={c.equipment?.replace(/_/g, " ")} />
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Why this score</h3>
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
                {c.factors.map((x, i) => (
                  <li key={i} className="flex items-start gap-3 px-3 py-2">
                    <span className={`w-10 shrink-0 text-right font-mono text-xs ${x.delta > 0 ? "text-emerald-600" : x.delta < 0 ? "text-rose-600" : "text-slate-400"}`}>{x.delta > 0 ? "+" : ""}{x.delta}</span>
                    <span><b>{x.label}:</b> <span className="text-slate-600">{x.note}</span></span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Log an outcome</h3>
              <input className={`${inputCls} mb-2`} placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                {OUTCOMES.map((o) => <button key={o.v} disabled={busy} className={btn2Cls} onClick={() => log(o.v)}>{o.l}</button>)}
                {c.email && <>
                  <button disabled={busy} className={btn2Cls} onClick={() => log("replied", "email")}>✉️ Replied</button>
                  <button disabled={busy} className={btn2Cls} onClick={() => log("bounced", "email")}>✉️ Bounced</button>
                </>}
              </div>
              {d && d.calls.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-slate-600">
                  {d.calls.map((x) => (
                    <li key={x.id}>{new Date(x.createdAt).toLocaleString()} — <b>{x.channel}</b>: {x.outcome.replace(/_/g, " ")}{x.notes ? ` — ${x.notes}` : ""}</li>
                  ))}
                </ul>
              )}
            </div>
            {err && <p className="text-sm text-rose-600">{err}</p>}
            <div className="flex gap-2 border-t border-slate-100 pt-3">
              <button className={btn2Cls} disabled={busy} onClick={verify}>Re-score</button>
              <button className={`${btn2Cls} text-rose-600`} onClick={del}>Delete</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Info({ k, v }: { k: string; v?: string | null }) {
  return <div><div className="text-xs text-slate-500">{k}</div><div className="font-medium capitalize">{v || "—"}</div></div>;
}

function AddCarrier({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ legalName: "", dotNumber: "", city: "", state: "", phone: "", email: "", fleetSize: "1" });
  const [err, setErr] = useState("");
  const submit = async () => {
    try {
      await api("/api/carriers", { method: "POST", body: JSON.stringify({ ...v, fleetSize: Number(v.fleetSize) || 0, dotNumber: v.dotNumber || null }) });
      onDone();
    } catch (e) { setErr((e as Error).message); }
  };
  const field = (k: keyof typeof v, p: string) => <input className={inputCls} placeholder={p} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md space-y-2 rounded-xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-semibold">Add carrier</h2>
        {field("legalName", "Company name *")}
        {field("dotNumber", "USDOT number")}
        <div className="grid grid-cols-2 gap-2">{field("city", "City")}{field("state", "State (TX)")}</div>
        {field("phone", "Phone")}
        {field("email", "Email")}
        {field("fleetSize", "Trucks")}
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-2"><button className={btn2Cls} onClick={onClose}>Cancel</button><button className={btnCls} onClick={submit}>Save &amp; score</button></div>
      </div>
    </div>
  );
}
