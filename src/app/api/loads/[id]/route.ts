import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { loads } from "@/db/schema";

export const dynamic = "force-dynamic";

const body = z.object({
  carrierId: z.number().int().nullable().optional(),
  status: z.enum(["open", "assigned", "delivered"]).optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const d = parsed.data;
  const set: Partial<typeof loads.$inferInsert> = {};
  if (d.carrierId !== undefined) {
    set.carrierId = d.carrierId;
    set.status = d.carrierId ? "assigned" : "open";
  }
  if (d.status) set.status = d.status;
  const [row] = await db.update(loads).set(set).where(eq(loads.id, id)).returning();
  if (!row) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(row);
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await db.delete(loads).where(eq(loads.id, Number((await ctx.params).id)));
  return Response.json({ ok: true });
}
