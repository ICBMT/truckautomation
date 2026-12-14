import { rescoreCarrier } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  const row = await rescoreCarrier(id);
  if (!row) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(row);
}
