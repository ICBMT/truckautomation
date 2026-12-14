import { NextRequest } from "next/server";
import { listCarriers } from "@/lib/queries";
import { TIER_LABEL, type Tier } from "@/lib/risk";

export const dynamic = "force-dynamic";

const esc = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: NextRequest) {
  const { items } = await listCarriers(req.nextUrl.searchParams, 50000);
  const head = ["dot_number", "mc_number", "legal_name", "dba_name", "officer", "city", "state", "phone", "cell", "email", "contactability", "tier", "best_channel", "confidence", "phone_type", "email_status", "fleet_size", "equipment"];
  const lines = [head.join(",")];
  for (const c of items) {
    lines.push(
      [c.dotNumber, c.mcNumber, c.legalName, c.dbaName, c.officer, c.city, c.state, c.phone, c.cell, c.email, c.score, TIER_LABEL[c.tier as Tier] ?? c.tier, c.bestChannel, c.confidence, c.phoneType, c.emailStatus, c.fleetSize, c.equipment]
        .map(esc)
        .join(","),
    );
  }
  return new Response(lines.join("\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="carriers.csv"',
    },
  });
}
