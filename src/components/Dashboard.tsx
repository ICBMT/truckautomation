"use client";
import { useEffect, useState } from "react";
import { api, Card } from "./shared";

type Stats = {
  total: number; avgScore: number; reachNow: number; worth: number; longShot: number; dont: number;
  withPhone: number; withEmail: number; both: number; byPhone: number; byEmail: number; calls: number;
  states: { state: string | null; n: number }[];
};

export default function Dashboard({ go }: { go: (t: string) => void }) {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => {
    const load = () => api<Stats>("/api/dashboard/stats").then(setS).catch(() => {});
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, []);
  if (!s) return <p className="text-sm text-slate-500">Loading…</p>;

  if (s.total === 0) {
    return (
      <Card>
        <div className="py-10 text-center">
          <h2 className="text-lg font-semibold">The pipeline is empty</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            There is no demo data. Pull real carriers from the free FMCSA census on the Harvest tab, or import your own CSV.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white" onClick={() => go("harvest")}>Start a harvest</button>
            <button className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium" onClick={() => go("import")}>Import CSV</button>
          </div>
        </div>
      </Card>
    );
  }

  const pct = (n: number) => (s.total ? Math.round((n / s.total) * 100) : 0);
  const tiles = [
    { l: "Carriers", v: s.total, c: "text-slate-900" },
    { l: "Reach now", v: s.reachNow, c: "text-emerald-600" },
    { l: "Worth a try", v: s.worth, c: "text-sky-600" },
    { l: "Long shot", v: s.longShot, c: "text-amber-600" },
    { l: "Don't contact", v: s.dont, c: "text-rose-600" },
    { l: "Avg contactability", v: s.avgScore, c: "text-slate-900" },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {tiles.map((t) => (
          <div key={t.l} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs uppercase tracking-wide text-slate-500">{t.l}</div>
            <div className={`mt-1 text-2xl font-bold tabular-nums ${t.c}`}>{t.v.toLocaleString()}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Reach by channel">
          <dl className="space-y-2 text-sm">
            <Row k="Valid phone" v={`${s.withPhone.toLocaleString()} (${pct(s.withPhone)}%)`} />
            <Row k="Usable email" v={`${s.withEmail.toLocaleString()} (${pct(s.withEmail)}%)`} />
            <Row k="Both routes" v={`${s.both.toLocaleString()} (${pct(s.both)}%)`} />
            <Row k="Best by phone (top tiers)" v={s.byPhone.toLocaleString()} />
            <Row k="Best by email (top tiers)" v={s.byEmail.toLocaleString()} />
            <Row k="Outcomes logged" v={s.calls.toLocaleString()} />
          </dl>
        </Card>
        <Card title="Top states">
          <ul className="space-y-1.5 text-sm">
            {s.states.map((x) => (
              <li key={x.state ?? "?"} className="flex items-center gap-2">
                <span className="w-8 font-medium">{x.state ?? "—"}</span>
                <div className="h-2 flex-1 rounded bg-slate-100">
                  <div className="h-2 rounded bg-slate-700" style={{ width: `${(x.n / s.states[0].n) * 100}%` }} />
                </div>
                <span className="w-12 text-right tabular-nums text-slate-600">{x.n}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Next step">
          <p className="text-sm text-slate-600">
            Work the <b>Reach now</b> list first. Every outcome you log re-weights that carrier&apos;s score, so the ranking gets sharper the more you call.
          </p>
          <button className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white" onClick={() => go("carriers")}>Open ranked list</button>
        </Card>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between border-b border-slate-100 pb-1.5">
      <dt className="text-slate-600">{k}</dt>
      <dd className="font-medium tabular-nums">{v}</dd>
    </div>
  );
}
