import { NextRequest } from "next/server";
import { z } from "zod";
import { listCarriers } from "@/lib/queries";
import { rescoreCarrier, upsertAndScore } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return Response.json(await listCarriers(req.nextUrl.searchParams));
}

const body = z.object({
  legalName: z.string().min(1),
  dotNumber: z.string().optional().nullable(),
  mcNumber: z.string().optional().nullable(),
  dbaName: z.string().optional().nullable(),
  officer: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  state: z.string().max(2).optional().nullable(),
  phone: z.string().optional().nullable(),
  cell: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  fleetSize: z.coerce.number().int().min(0).optional(),
  equipment: z.string().optional().nullable(),
});

export async function POST(req: NextRequest) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "invalid" }, { status: 400 });
  const { id } = await upsertAndScore({ ...parsed.data, source: "manual" });
  return Response.json(await rescoreCarrier(id), { status: 201 });
}
