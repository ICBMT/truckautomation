import { NextRequest } from "next/server";
import { parseCsv } from "@/lib/csv";
import { upsertAndScore, type CarrierRecord } from "@/lib/pipeline";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const ALIASES: Record<string, string[]> = {
  dotNumber: ["dot_number", "dot", "usdot", "usdot_number"],
  mcNumber: ["mc_number", "mc", "docket"],
  legalName: ["legal_name", "name", "company", "company_name", "carrier", "carrier_name"],
  dbaName: ["dba_name", "dba"],
  officer: ["officer", "contact", "contact_name", "company_officer_1", "owner"],
  address: ["address", "street", "phy_street"],
  city: ["city", "phy_city"],
  state: ["state", "phy_state", "st"],
  zip: ["zip", "zipcode", "phy_zip", "postal"],
  phone: ["phone", "telephone", "business_phone", "phone_number"],
  cell: ["cell", "cell_phone", "mobile"],
  email: ["email", "email_address", "e-mail"],
  fleetSize: ["fleet_size", "power_units", "trucks", "fleetsize"],
  equipment: ["equipment", "equipment_type", "trailer"],
  mcs150Date: ["mcs150_date", "mcs150"],
};

export async function POST(req: NextRequest) {
  const { csv } = (await req.json().catch(() => ({}))) as { csv?: string };
  if (!csv?.trim()) return Response.json({ error: "empty file" }, { status: 400 });
  const rows = parseCsv(csv);
  if (rows.length < 2) return Response.json({ error: "no data rows" }, { status: 400 });
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const col: Record<string, number> = {};
  for (const [key, names] of Object.entries(ALIASES)) {
    const i = header.findIndex((h) => names.includes(h));
    if (i >= 0) col[key] = i;
  }
  if (col.legalName === undefined) {
    return Response.json({ error: "no company-name column found (expected name / legal_name / company)" }, { status: 400 });
  }
  let created = 0, updated = 0, skipped = 0, errors = 0;
  for (const r of rows.slice(1)) {
    const get = (k: string) => (col[k] !== undefined ? r[col[k]]?.trim() || null : null);
    const name = get("legalName");
    if (!name) { skipped++; continue; }
    const rec: CarrierRecord = {
      legalName: name,
      dotNumber: get("dotNumber"),
      mcNumber: get("mcNumber"),
      dbaName: get("dbaName"),
      officer: get("officer"),
      address: get("address"),
      city: get("city"),
      state: get("state"),
      zip: get("zip"),
      phone: get("phone"),
      cell: get("cell"),
      email: get("email"),
      fleetSize: parseInt(get("fleetSize") ?? "", 10) || 0,
      equipment: get("equipment"),
      mcs150Date: get("mcs150Date"),
      mcStatus: get("mcNumber") ? "A" : null,
      source: "import",
    };
    try {
      const res = await upsertAndScore(rec);
      if (res.inserted) created++; else updated++;
    } catch {
      errors++;
    }
  }
  return Response.json({ created, updated, skipped, errors });
}
