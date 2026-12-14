import { sql } from "drizzle-orm";
import { db } from "@/db";
import { carriers, calls } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const [t] = await db
    .select({
      total: sql<number>`count(*)::int`,
      avgScore: sql<number>`coalesce(round(avg(score)),0)::int`,
      reachNow: sql<number>`count(*) filter (where tier='reach_now')::int`,
      worth: sql<number>`count(*) filter (where tier='worth_a_try')::int`,
      longShot: sql<number>`count(*) filter (where tier='long_shot')::int`,
      dont: sql<number>`count(*) filter (where tier='dont_contact')::int`,
      withPhone: sql<number>`count(*) filter (where phone_valid)::int`,
      withEmail: sql<number>`count(*) filter (where email_status in ('valid','role','free'))::int`,
      both: sql<number>`count(*) filter (where phone_valid and email_status in ('valid','role','free'))::int`,
      byPhone: sql<number>`count(*) filter (where best_channel='phone' and tier in ('reach_now','worth_a_try'))::int`,
      byEmail: sql<number>`count(*) filter (where best_channel='email' and tier in ('reach_now','worth_a_try'))::int`,
    })
    .from(carriers);
  const [c] = await db.select({ n: sql<number>`count(*)::int` }).from(calls);
  const states = await db
    .select({ state: carriers.state, n: sql<number>`count(*)::int` })
    .from(carriers)
    .groupBy(carriers.state)
    .orderBy(sql`count(*) desc`)
    .limit(8);
  return Response.json({ ...t, calls: c.n, states });
}
