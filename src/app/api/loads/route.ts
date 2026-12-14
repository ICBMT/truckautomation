import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { carriers, loads } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const items = await db
    .select({ load: loads, carrierName: carriers.legalName })
    .from(loads)
    .leftJoin(carriers, eq(loads.carrierId, carriers.id))
    .orderBy(desc(loads.createdAt))
    .limit(100);
  return Response.json({ items: items.map((r) => ({ ...r.load, carrierName: r.carrierName })) });
}

const body = z.object({
  reference: z.string().optional().nullable(),
  originCity: z.string().optional().nullable(),
  originState: z.string().length(2),
  destCity: z.string().optional().nullable(),
  destState: z.string().length(2),
  equipment: z.string().optional().nullable(),
  weight: z.coerce.number().int().optional().nullable(),
  rate: z.coerce.number().optional().nullable(),
  pickupDate: z.string().optional().nullable(),
});

export async function POST(req: NextRequest) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "origin and destination state (2 letters) are required" }, { status: 400 });
  const d = parsed.data;
  const [row] = await db
    .insert(loads)
    .values({ ...d, originState: d.originState.toUpperCase(), destState: d.destState.toUpperCase() })
    .returning();
  return Response.json(row, { status: 201 });
}
