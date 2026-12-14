import { eq } from "drizzle-orm";
import { db } from "@/db";
import { jobs } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const [job] = await db
    .update(jobs)
    .set({ stopRequested: true })
    .where(eq(jobs.id, Number((await ctx.params).id)))
    .returning();
  if (!job) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(job);
}
