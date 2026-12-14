"use client";
import { useState } from "react";
import Dashboard from "./Dashboard";
import Carriers from "./Carriers";
import Harvest from "./Harvest";
import Loads from "./Loads";
import ImportCsv from "./Import";

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "carriers", label: "Carriers" },
  { id: "harvest", label: "Harvest" },
  { id: "loads", label: "Loads" },
  { id: "import", label: "Import" },
];

export default function App() {
  const [tab, setTab] = useState("dashboard");
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3">
          <div>
            <div className="text-lg font-bold tracking-tight">🚛 TruckAuto</div>
            <div className="text-xs text-slate-500">Free carrier harvest &amp; contactability for dispatch</div>
          </div>
          <nav className="flex flex-wrap gap-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === t.id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-5">
        {tab === "dashboard" && <Dashboard go={setTab} />}
        {tab === "carriers" && <Carriers />}
        {tab === "harvest" && <Harvest />}
        {tab === "loads" && <Loads />}
        {tab === "import" && <ImportCsv />}
      </main>
      <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-slate-500">
        Scores are probabilities, not guarantees. Data: FMCSA Company Census via US DOT Open Data. Respect TCPA, DNC and CAN-SPAM before you dial or write.
      </footer>
    </div>
  );
}
