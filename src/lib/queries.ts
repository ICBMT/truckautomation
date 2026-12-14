import { and, desc, eq, ilike, or, sql, gte, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { carriers } from "@/db/schema";

export function carrierFilters(sp: URLSearchParams): SQL | undefined {
  const w: SQL[] = [];
  const q = sp.get("q")?.trim();
  if (q) {
    const like = `%${q}%`;
    const digits = q.replace(/\D/g, "");
    const parts = [
      ilike(carriers.legalName, like),
      ilike(carriers.dbaName, like),
      ilike(carriers.email, like),
      ilike(carriers.city, like),
      ilike(carriers.officer, like),
      ilike(carriers.dotNumber, like),
      ilike(carriers.mcNumber, like),
    ];
    if (digits.length >= 4) parts.push(ilike(carriers.phoneNormalized, `%${digits}%`));
    w.push(or(...parts)!);
  }
  const tier = sp.get("tier");
  if (tier) w.push(eq(carriers.tier, tier));
  const channel = sp.get("channel");
  if (channel) w.push(eq(carriers.bestChannel, channel));
  const state = sp.get("state");
  if (state) w.push(eq(carriers.state, state.toUpperCase()));
  const eqp = sp.get("equipment");
  if (eqp) w.push(ilike(carriers.equipment, `%${eqp}%`));
  const es = sp.get("emailStatus");
  if (es) w.push(eq(carriers.emailStatus, es));
  const min = Number(sp.get("minScore"));
  if (min > 0) w.push(gte(carriers.score, min));
  return w.length ? and(...w) : undefined;
}

export async function listCarriers(sp: URLSearchParams, forceLimit?: number) {
  const where = carrierFilters(sp);
  const limit = forceLimit ?? Math.min(200, Math.max(1, Number(sp.get("limit")) || 50));
  const offset = Math.max(0, Number(sp.get("offset")) || 0);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(carriers).where(where);
  const items = await db
    .select()
    .from(carriers)
    .where(where)
    .orderBy(desc(carriers.score), desc(carriers.confidence), desc(carriers.fleetSize))
    .limit(limit)
    .offset(offset);
  return { items, total: n, limit, offset };
}
