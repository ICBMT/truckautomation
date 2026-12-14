import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { calls, carriers } from "@/db/schema";
import { rescoreCarrier } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

const body = z.object({
  carrierId: z.number().int(),
  channel: z.enum(["phone", "sms", "email"]).default("phone"),
  outcome: z.enum(["answered", "interested", "booked", "not_interested", "voicemail", "no_answer", "wrong_number", "disconnected", "replied", "bounced"]),
  notes: z.string().max(1000).optional().nullable(),
});

export async function POST(req: NextRequest) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "invalid" }, { status: 400 });
  const d = parsed.data;
  const [c] = await db.select({ id: carriers.id }).from(carriers).where(eq(carriers.id, d.carrierId));
  if (!c) return Response.json({ error: "carrier not found" }, { status: 404 });
  await db.insert(calls).values({ carrierId: d.carrierId, channel: d.channel, outcome: d.outcome, notes: d.notes ?? null });
  await db.update(carriers).set({ lastContactedAt: new Date() }).where(eq(carriers.id, d.carrierId));
  const carrier = await rescoreCarrier(d.carrierId);
  return Response.json({ carrier }, { status: 201 });
}
