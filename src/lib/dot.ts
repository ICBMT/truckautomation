// US DOT Open Data (FMCSA Company Census File) client — SODA/SoQL, no key required.
import type { CarrierRecord } from "./pipeline";

export const DOT_BASE = process.env.DOT_BASE_URL || "https://data.transportation.gov";
export const DOT_DATASET = process.env.DOT_DATASET_ID || "az4n-8mr2";
const RATE = Number(process.env.DOT_RATE_PER_SEC || 1);
const TTL = Number(process.env.DOT_CACHE_TTL || 3600) * 1000;

const FIELDS = [
  "dot_number", "legal_name", "dba_name", "company_officer_1", "phy_street", "phy_city", "phy_state",
  "phy_zip", "phone", "cell_phone", "email_address", "status_code", "mcs150_date", "power_units",
  "total_drivers", "carrier_operation", "classdef", "docket1prefix", "docket1", "docket1_status_code",
  "docket2prefix", "docket2", "docket2_status_code", "crgo_genfreight", "crgo_coldfood", "crgo_meat",
  "crgo_produce", "crgo_logpole", "crgo_metalsheet", "crgo_machlrg", "crgo_construct", "crgo_liqgas",
  "crgo_chem", "crgo_drybulk", "crgo_motoveh", "crgo_intermodal", "crgo_bldgmat",
];

type Row = Record<string, string | undefined>;
const cache = new Map<string, { at: number; rows: Row[] }>();
let lastCall = 0;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function throttle() {
  const gap = 1000 / Math.max(RATE, 0.05);
  const wait = lastCall + gap - Date.now();
  lastCall = Math.max(Date.now(), lastCall + (wait > 0 ? gap : 0));
  if (wait > 0) await sleep(wait);
}

export async function soda(params: Record<string, string>, log?: (m: string) => void): Promise<Row[]> {
  const qs = new URLSearchParams(params).toString();
  const url = `${DOT_BASE}/resource/${DOT_DATASET}.json?${qs}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL) return hit.rows;

  const headers: Record<string, string> = { Accept: "application/json" };
  if (process.env.SOCRATA_APP_TOKEN) headers["X-App-Token"] = process.env.SOCRATA_APP_TOKEN;

  for (let attempt = 0; attempt < 7; attempt++) {
    await throttle();
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(45000) });
      if (res.ok) {
        const rows = (await res.json()) as Row[];
        cache.set(url, { at: Date.now(), rows });
        if (cache.size > 50) cache.delete(cache.keys().next().value as string);
        return rows;
      }
      if (res.status === 429 || res.status >= 500) {
        const ra = Number(res.headers.get("retry-after"));
        const wait = ra > 0 ? ra * 1000 : Math.min(60000, 2000 * 2 ** attempt);
        log?.(`portal answered ${res.status}; backing off ${Math.round(wait / 1000)}s (attempt ${attempt + 1}/7)`);
        await sleep(wait);
        continue;
      }
      throw new Error(`portal error ${res.status}: ${(await res.text()).slice(0, 200)}`);
    } catch (e) {
      if (attempt === 6) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.startsWith("portal error")) throw e;
      log?.(`network problem (${msg}); retrying`);
      await sleep(Math.min(30000, 2000 * 2 ** attempt));
    }
  }
  throw new Error("portal kept throttling — try again later, narrow by state, or set SOCRATA_APP_TOKEN");
}

export type PageOpts = {
  after: number;
  limit: number;
  states?: string[];
  activeOnly?: boolean;
  forHireOnly?: boolean;
  requireContact?: boolean;
};

export async function fetchPage(o: PageOpts, log?: (m: string) => void) {
  const where = [`dot_number > ${Math.floor(o.after)}`];
  if (o.activeOnly !== false) where.push(`status_code = 'A'`);
  if (o.forHireOnly) where.push(`docket1prefix = 'MC'`);
  if (o.requireContact) where.push(`(phone IS NOT NULL OR cell_phone IS NOT NULL OR email_address IS NOT NULL)`);
  const states = (o.states ?? []).filter((s) => /^[A-Za-z]{2}$/.test(s));
  if (states.length) where.push(`phy_state in (${states.map((s) => `'${s.toUpperCase()}'`).join(",")})`);
  return soda(
    {
      $select: FIELDS.join(","),
      $where: where.join(" AND "),
      $order: "dot_number",
      $limit: String(o.limit),
    },
    log,
  );
}

const num = (v?: string) => {
  const n = parseInt(v ?? "", 10);
  return isNaN(n) ? 0 : n;
};

export function equipmentFrom(r: Row) {
  const eq = new Set<string>();
  if (r.crgo_coldfood === "X" || r.crgo_meat === "X" || r.crgo_produce === "X") eq.add("reefer");
  if (r.crgo_genfreight === "X" || r.crgo_drybulk === "X") eq.add("dry_van");
  if (r.crgo_logpole === "X" || r.crgo_metalsheet === "X" || r.crgo_machlrg === "X" || r.crgo_construct === "X" || r.crgo_bldgmat === "X") eq.add("flatbed");
  if (r.crgo_liqgas === "X" || r.crgo_chem === "X") eq.add("tanker");
  if (r.crgo_motoveh === "X") eq.add("auto_hauler");
  if (r.crgo_intermodal === "X") eq.add("container");
  return [...eq].join(",") || null;
}

export function normalizeRow(r: Row): CarrierRecord | null {
  if (!r.dot_number || !r.legal_name) return null;
  let mc: string | null = null;
  let mcStatus: string | null = null;
  for (const n of ["1", "2"]) {
    if (r[`docket${n}prefix`] === "MC" && r[`docket${n}`]) {
      mc = `MC-${r[`docket${n}`]}`;
      mcStatus = r[`docket${n}_status_code`] ?? null;
      break;
    }
  }
  const op: Record<string, string> = { A: "Interstate", B: "Intrastate HM", C: "Intrastate non-HM" };
  return {
    dotNumber: String(r.dot_number),
    mcNumber: mc,
    legalName: r.legal_name,
    dbaName: r.dba_name ?? null,
    officer: r.company_officer_1 ?? null,
    address: r.phy_street ?? null,
    city: r.phy_city ?? null,
    state: r.phy_state ?? null,
    zip: r.phy_zip?.slice(0, 5) ?? null,
    phone: r.phone ?? null,
    cell: r.cell_phone ?? null,
    email: r.email_address ?? null,
    usdotStatus: r.status_code ?? "A",
    mcStatus,
    mcs150Date: r.mcs150_date ?? null,
    fleetSize: num(r.power_units),
    drivers: num(r.total_drivers),
    operationClass: (r.carrier_operation && op[r.carrier_operation]) || r.classdef || null,
    equipment: equipmentFrom(r),
    source: "dot_census",
  };
}
