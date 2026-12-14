"use client";
import { useState } from "react";
import { api, btnCls, Card } from "./shared";

export default function ImportCsv() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ created: number; updated: number; skipped: number; errors: number } | null>(null);
  const [err, setErr] = useState("");

  const run = async () => {
    if (!file) return;
    setBusy(true); setErr(""); setRes(null);
    try {
      setRes(await api("/api/carriers/import", { method: "POST", body: JSON.stringify({ csv: await file.text() }) }));
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <b>Read before you upload.</b> Only import business contacts you have a lawful basis to call. Cold-calling a US mobile number without
        consent can carry TCPA damages of $500–$1,500 per call. Scrub against the National Do Not Call Registry, honor opt-outs, and only call 8am–9pm in the
        recipient&apos;s local time.
      </div>
      <Card title="Import your book of business">
        <p className="mb-3 text-sm text-slate-600">
          CSV with a header row. Recognised columns (case-insensitive): <code>name / legal_name / company</code>, <code>dot_number</code>, <code>mc_number</code>,
          <code> phone</code>, <code>cell</code>, <code>email</code>, <code>city</code>, <code>state</code>, <code>fleet_size</code>, <code>equipment</code>, <code>officer</code>.
          Rows are scored as they arrive; rows with a matching DOT number update the existing carrier.
        </p>
        <input type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mb-3 block w-full text-sm" />
        <button className={btnCls} disabled={!file || busy} onClick={run}>{busy ? "Scoring rows…" : "Import & score"}</button>
        {err && <p className="mt-3 text-sm text-rose-600">{err}</p>}
        {res && (
          <p className="mt-3 text-sm text-emerald-700">
            Done — {res.created} created, {res.updated} updated, {res.skipped} skipped, {res.errors} errors.
          </p>
        )}
      </Card>
    </div>
  );
}
