import { NextRequest } from "next/server";
import { and, desc, gte, ilike, sql } from "drizzle-orm";
import { db } from "@/db";
import { carriers } from "@/db/schema";

export const dynamic = "force-dynamic";

// Ranked carriers for a load: contactability + lane proximity + equipment fit.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const origin = (sp.get("originState") ?? "").toUpperCase().slice(0, 2);
  const dest = (sp.get("destState") ?? "").toUpperCase().slice(0, 2);
  const equip = (sp.get("equipment") ?? "").trim();
  const where = [gte(carriers.score, 15)];
  if (equip) where.push(ilike(carriers.equipment, `%${equip}%`));
  const rank = sql<number>`(${carriers.score}
      + case when ${carriers.state} = ${origin} then 25 else 0 end
      + case when ${carriers.state} = ${dest} then 8 else 0 end
      + least(${carriers.fleetSize}, 10))`;
  const items = await db
    .select({ carrier: carriers, rank })
    .from(carriers)
    .where(and(...where))
    .orderBy(desc(rank), desc(carriers.confidence))
    .limit(25);
  return Response.json({
    items: items.map((i) => ({
      ...i.carrier,
      rank: Number(i.rank),
      laneNote: i.carrier.state === origin ? "based at origin" : i.carrier.state === dest ? "based at destination" : null,
    })),
  });
}
