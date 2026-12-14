import { eq } from "drizzle-orm";
import { db } from "@/db";
import { jobs } from "@/db/schema";
import { reapOrphans } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await reapOrphans();
  const [job] = await db.select().from(jobs).where(eq(jobs.id, Number((await ctx.params).id)));
  if (!job) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(job);
}
