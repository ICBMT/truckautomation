import { NextRequest } from "next/server";
import { desc } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { jobs } from "@/db/schema";
import { reapOrphans, startJob } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function GET() {
  await reapOrphans();
  const items = await db.select().from(jobs).orderBy(desc(jobs.id)).limit(10);
  return Response.json({ items });
}

const body = z.object({
  states: z.array(z.string().length(2)).max(60).default([]),
  targetCount: z.coerce.number().int().min(0).max(5_000_000).default(0),
  continuous: z.boolean().default(false),
  activeOnly: z.boolean().default(true),
  forHireOnly: z.boolean().default(true),
  requireContact: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "invalid parameters" }, { status: 400 });
  const job = await startJob(parsed.data);
  return Response.json(job, { status: 201 });
}
