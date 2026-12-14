"use client";
import { useCallback, useEffect, useState } from "react";
import { api, btn2Cls, btnCls, Card, inputCls, STATES } from "./shared";

type Job = {
  id: number; status: string; scanned: number; created: number; updated: number; skipped: number; errors: number;
  log: string[]; params: { states?: string[]; targetCount?: number; continuous?: boolean }; createdAt: string; stopRequested: boolean;
};
type Diag = { ok: boolean; error?: string; name?: string; rowsUpdatedAt?: string; activeCarriers?: number; latencyMs: number; tokenConfigured?: boolean; sample?: Record<string, string> | null };

export default function Harvest() {
  const [states, setStates] = useState<string[]>([]);
  const [target, setTarget] = useState("500");
  const [continuous, setContinuous] = useState(false);
  const [forHire, setForHire] = useState(true);
  const [needContact, setNeedContact] = useState(true);
  const [active, setActive] = useState(true);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [err, setErr] = useState("");
  const [diag, setDiag] = useState<Diag | null>(null);
  const [probing, setProbing] = useState(false);

  const refresh = useCallback(() => api<{ items: Job[] }>("/api/fetch/jobs").then((r) => setJobs(r.items)).catch(() => {}), []);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, [refresh]);

  const start = async () => {
    setErr("");
    try {
      await api("/api/fetch/jobs", {
        method: "POST",
        body: JSON.stringify({ states, targetCount: Number(target) || 0, continuous, activeOnly: active, forHireOnly: forHire, requireContact: needContact }),
      });
      refresh();
    } catch (e) { setErr((e as Error).message); }
  };
  const stop = async (id: number) => { await api(`/api/fetch/jobs/${id}/stop`, { method: "POST" }); refresh(); };
  const probe = async () => {
    setProbing(true);
    setDiag(await fetch("/api/fetch/diagnose").then((r) => r.json()).catch(() => ({ ok: false, error: "request failed", latencyMs: 0 })));
    setProbing(false);
  };
  const toggle = (s: string) => setStates((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]));
  const live = jobs.find((j) => j.status === "running" || j.status === "queued");
  const shown = live ?? jobs[0];

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-2">
        <Card title="US DOT Open Data — Company Census">
          <p className="mb-3 text-sm text-slate-600">
            Live FMCSA registry (data.transportation.gov). Free, no API key, no account. Every record is scored the moment it lands.
          </p>
          <div className="mb-1 text-xs font-medium text-slate-500">States ({states.length ? states.join(", ") : "all — slow, millions of rows"})</div>
          <div className="mb-3 flex max-h-32 flex-wrap gap-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
            {STATES.map((s) => (
              <button key={s} onClick={() => toggle(s)} className={`rounded px-1.5 py-0.5 text-xs font-medium ${states.includes(s) ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{s}</button>
            ))}
          </div>
          <label className="mb-3 block text-sm">Stop after N carriers (0 = unlimited)
            <input className={`${inputCls} mt-1`} type="number" min={0} value={target} onChange={(e) => setTarget(e.target.value)} />
          </label>
          <div className="mb-4 space-y-1.5 text-sm">
            <Check v={active} set={setActive} l="Active USDOT only" />
            <Check v={forHire} set={setForHire} l="For-hire carriers with an MC docket" />
            <Check v={needContact} set={setNeedContact} l="Only records with a phone or email" />
            <Check v={continuous} set={setContinuous} l="Continuous — loop the source to keep changes flowing in" />
          </div>
          {err && <p className="mb-2 text-sm text-rose-600">{err}</p>}
          <button className={btnCls} disabled={!!live} onClick={start}>{live ? "Harvest running…" : "Start harvest"}</button>
        </Card>

        <Card title="Portal probe" right={<button className={btn2Cls} onClick={probe} disabled={probing}>{probing ? "Probing…" : "Run probe"}</button>}>
          {!diag ? <p className="text-sm text-slate-500">Check dataset freshness, active carrier count and latency.</p> : diag.ok ? (
            <dl className="space-y-1 text-sm">
              <div>Dataset: <b>{diag.name}</b></div>
              <div>Updated: <b>{diag.rowsUpdatedAt ? new Date(diag.rowsUpdatedAt).toLocaleString() : "—"}</b></div>
              <div>Active carriers: <b>{diag.activeCarriers?.toLocaleString()}</b></div>
              <div>Latency: <b>{diag.latencyMs} ms</b> · app token: <b>{diag.tokenConfigured ? "yes" : "no"}</b></div>
              {diag.sample && <pre className="mt-2 overflow-x-auto rounded bg-slate-50 p-2 text-xs">{JSON.stringify(diag.sample, null, 1)}</pre>}
            </dl>
          ) : <p className="text-sm text-rose-600">Probe failed: {diag.error}</p>}
        </Card>
      </div>

      <div className="space-y-4 lg:col-span-3">
        {!shown ? (
          <Card><p className="py-10 text-center text-sm text-slate-500">No harvests yet. Pick a state or two and press Start.</p></Card>
        ) : (
          <Card
            title={`Harvest #${shown.id} — ${shown.status}`}
            right={(shown.status === "running" || shown.status === "queued") && (
              <button className={btn2Cls} disabled={shown.stopRequested} onClick={() => stop(shown.id)}>{shown.stopRequested ? "Stopping…" : "Stop"}</button>
            )}
          >
            <div className="mb-3 grid grid-cols-5 gap-2 text-center">
              {([["Scanned", shown.scanned], ["New", shown.created], ["Updated", shown.updated], ["Skipped", shown.skipped], ["Errors", shown.errors]] as const).map(([l, v]) => (
                <div key={l} className="rounded-lg bg-slate-50 p-2">
                  <div className="text-lg font-bold tabular-nums">{v.toLocaleString()}</div>
                  <div className="text-xs text-slate-500">{l}</div>
                </div>
              ))}
            </div>
            <div className="mb-2 text-xs text-slate-500">
              States: {shown.params.states?.length ? shown.params.states.join(", ") : "all"} · target {shown.params.targetCount || "unlimited"}{shown.params.continuous ? " · continuous" : ""}
            </div>
            <pre className="h-80 overflow-y-auto rounded-lg bg-slate-900 p-3 text-xs leading-relaxed text-slate-100">{shown.log.length ? [...shown.log].reverse().join("\n") : "waiting…"}</pre>
          </Card>
        )}
        {jobs.length > 1 && (
          <Card title="Previous runs">
            <ul className="space-y-1 text-sm">
              {jobs.filter((j) => j !== shown).map((j) => (
                <li key={j.id} className="flex justify-between text-slate-600">
                  <span>#{j.id} · {new Date(j.createdAt).toLocaleString()} · {j.params.states?.join(",") || "all"}</span>
                  <span>{j.status} · {j.created} new / {j.updated} upd</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

function Check({ v, set, l }: { v: boolean; set: (b: boolean) => void; l: string }) {
  return (
    <label className="flex items-center gap-2">
      <input type="checkbox" checked={v} onChange={(e) => set(e.target.checked)} className="h-4 w-4" /> {l}
    </label>
  );
}
