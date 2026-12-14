"use client";
import type { ReactNode } from "react";

export type Carrier = {
  id: number;
  dotNumber: string | null;
  mcNumber: string | null;
  legalName: string;
  dbaName: string | null;
  officer: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  phone: string | null;
  cell: string | null;
  email: string | null;
  usdotStatus: string | null;
  mcStatus: string | null;
  outOfService: boolean;
  mcs150Date: string | null;
  fleetSize: number;
  drivers: number;
  operationClass: string | null;
  equipment: string | null;
  source: string;
  phoneType: string | null;
  phoneNormalized: string | null;
  emailStatus: string | null;
  emailMx: string | null;
  score: number;
  tier: string;
  bestChannel: string;
  confidence: number;
  factors: { label: string; delta: number; note: string }[];
  lastContactedAt: string | null;
  rank?: number;
  laneNote?: string | null;
};

export async function api<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { "content-type": "application/json", ...(init.headers ?? {}) } : init?.headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export const TIERS: Record<string, { label: string; cls: string }> = {
  reach_now: { label: "Reach now", cls: "bg-emerald-100 text-emerald-800 ring-emerald-200" },
  worth_a_try: { label: "Worth a try", cls: "bg-sky-100 text-sky-800 ring-sky-200" },
  long_shot: { label: "Long shot", cls: "bg-amber-100 text-amber-800 ring-amber-200" },
  dont_contact: { label: "Don't contact", cls: "bg-rose-100 text-rose-800 ring-rose-200" },
};

export function TierBadge({ tier }: { tier: string }) {
  const t = TIERS[tier] ?? TIERS.dont_contact;
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${t.cls}`}>{t.label}</span>;
}

export function ScoreBar({ score }: { score: number }) {
  const color = score >= 60 ? "bg-emerald-500" : score >= 35 ? "bg-sky-500" : score >= 15 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded bg-slate-200">
        <div className={`h-full ${color}`} style={{ width: `${score}%` }} />
      </div>
      <span className="w-7 text-right text-sm font-semibold tabular-nums">{score}</span>
    </div>
  );
}

export const STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
export const EQUIPMENT = ["dry_van", "reefer", "flatbed", "tanker", "auto_hauler", "container"];
export const OUTCOMES: { v: string; l: string; ch?: string }[] = [
  { v: "answered", l: "Answered" },
  { v: "interested", l: "Interested" },
  { v: "booked", l: "Booked a load" },
  { v: "not_interested", l: "Not interested" },
  { v: "voicemail", l: "Voicemail" },
  { v: "no_answer", l: "No answer" },
  { v: "wrong_number", l: "Wrong number" },
  { v: "disconnected", l: "Disconnected" },
];

export function Card({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-200";
export const btnCls =
  "rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50";
export const btn2Cls =
  "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

export const phoneHref = (p: string | null) => (p ? `tel:+1${p.replace(/\D/g, "").slice(-10)}` : undefined);
