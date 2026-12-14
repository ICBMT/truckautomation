import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { calls, carriers } from "@/db/schema";
import { checkMx } from "./email";
import { analyzePhone } from "./nanp";
import { scoreCarrier } from "./risk";

export type CarrierRecord = {
  dotNumber?: string | null;
  mcNumber?: string | null;
  legalName: string;
  dbaName?: string | null;
  officer?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  phone?: string | null;
  cell?: string | null;
  email?: string | null;
  usdotStatus?: string | null;
  mcStatus?: string | null;
  outOfService?: boolean;
  mcs150Date?: string | null;
  fleetSize?: number;
  drivers?: number;
  operationClass?: string | null;
  equipment?: string | null;
  source?: string;
};

const clean = (v: string | null | undefined) => {
  const t = v?.trim();
  return t ? t : null;
};

async function sharedCount(phoneNorm: string | null, selfDot: string | null, selfId?: number) {
  if (!phoneNorm) return 0;
  const conds = [eq(carriers.phoneNormalized, phoneNorm)];
  if (selfId) conds.push(ne(carriers.id, selfId));
  else if (selfDot) conds.push(sql`${carriers.dotNumber} is distinct from ${selfDot}`);
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(carriers)
    .where(and(...conds));
  return r?.n ?? 0;
}

function toInput(r: CarrierRecord, mx: "ok" | "none" | "unchecked") {
  return {
    phone: clean(r.phone),
    cell: clean(r.cell),
    email: clean(r.email)?.toLowerCase() ?? null,
    state: clean(r.state)?.toUpperCase() ?? null,
    usdotStatus: r.usdotStatus ?? "A",
    mcStatus: r.mcStatus ?? null,
    outOfService: !!r.outOfService,
    mcs150Date: clean(r.mcs150Date),
    fleetSize: r.fleetSize ?? 0,
    officer: clean(r.officer),
    emailMx: mx,
  };
}

export async function upsertAndScore(r: CarrierRecord): Promise<{ id: number; inserted: boolean }> {
  const dot = clean(r.dotNumber);
  const mx = await checkMx(clean(r.email)?.toLowerCase() ?? null);
  const input = toInput(r, mx);
  const phoneNorm =
    analyzePhone(input.cell ?? input.phone, { isCell: !!input.cell }).normalized ??
    analyzePhone(input.phone).normalized;
  const shared = await sharedCount(phoneNorm, dot);
  const s = scoreCarrier(input, shared, []);

  const values = {
    dotNumber: dot,
    mcNumber: clean(r.mcNumber),
    legalName: r.legalName.trim() || "(unnamed)",
    dbaName: clean(r.dbaName),
    officer: input.officer,
    address: clean(r.address),
    city: clean(r.city),
    state: input.state,
    zip: clean(r.zip),
    phone: input.phone,
    cell: input.cell,
    email: input.email,
    usdotStatus: input.usdotStatus,
    mcStatus: input.mcStatus,
    outOfService: input.outOfService,
    mcs150Date: input.mcs150Date,
    fleetSize: input.fleetSize,
    drivers: r.drivers ?? 0,
    operationClass: clean(r.operationClass),
    equipment: clean(r.equipment),
    source: r.source ?? "manual",
    phoneType: s.phoneType,
    phoneNormalized: s.phoneNormalized,
    phoneValid: s.phoneValid,
    emailStatus: s.emailStatus,
    emailMx: mx,
    score: s.score,
    tier: s.tier,
    bestChannel: s.bestChannel,
    confidence: s.confidence,
    factors: s.factors,
    updatedAt: new Date(),
  };

  if (!dot) {
    const [row] = await db.insert(carriers).values(values).returning({ id: carriers.id });
    return { id: row.id, inserted: true };
  }
  const { dotNumber: _d, ...updateSet } = values;
  void _d;
  const [row] = await db
    .insert(carriers)
    .values(values)
    .onConflictDoUpdate({ target: carriers.dotNumber, set: updateSet })
    .returning({ id: carriers.id, inserted: sql<boolean>`(xmax = 0)` });
  if (!row.inserted) await rescoreCarrier(row.id); // fold in existing call history
  return { id: row.id, inserted: row.inserted };
}

export async function rescoreCarrier(id: number) {
  const [c] = await db.select().from(carriers).where(eq(carriers.id, id));
  if (!c) return null;
  const hist = await db.select({ channel: calls.channel, outcome: calls.outcome }).from(calls).where(eq(calls.carrierId, id));
  const mx = await checkMx(c.email);
  const input = {
    phone: c.phone,
    cell: c.cell,
    email: c.email,
    state: c.state,
    usdotStatus: c.usdotStatus,
    mcStatus: c.mcStatus,
    outOfService: c.outOfService,
    mcs150Date: c.mcs150Date,
    fleetSize: c.fleetSize,
    officer: c.officer,
    emailMx: mx,
  };
  const phoneNorm = analyzePhone(c.cell ?? c.phone, { isCell: !!c.cell }).normalized ?? analyzePhone(c.phone).normalized;
  const shared = await sharedCount(phoneNorm, c.dotNumber, c.id);
  const s = scoreCarrier(input, shared, hist);
  const [row] = await db
    .update(carriers)
    .set({
      phoneType: s.phoneType,
      phoneNormalized: s.phoneNormalized,
      phoneValid: s.phoneValid,
      emailStatus: s.emailStatus,
      emailMx: mx,
      score: s.score,
      tier: s.tier,
      bestChannel: s.bestChannel,
      confidence: s.confidence,
      factors: s.factors,
      updatedAt: new Date(),
    })
    .where(eq(carriers.id, id))
    .returning();
  return row;
}
