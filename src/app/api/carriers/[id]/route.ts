import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { calls, carriers } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  const [carrier] = await db.select().from(carriers).where(eq(carriers.id, id));
  if (!carrier) return Response.json({ error: "not found" }, { status: 404 });
  const history = await db.select().from(calls).where(eq(calls.carrierId, id)).orderBy(desc(calls.createdAt)).limit(50);
  return Response.json({ carrier, calls: history });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  await db.delete(carriers).where(eq(carriers.id, id));
  return Response.json({ ok: true });
}
