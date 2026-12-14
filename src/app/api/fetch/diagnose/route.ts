import { DOT_BASE, DOT_DATASET, soda } from "@/lib/dot";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  try {
    const meta = await fetch(`${DOT_BASE}/api/views/${DOT_DATASET}.json`, { signal: AbortSignal.timeout(20000) })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    const count = await soda({ $select: "count(*) as n", $where: "status_code = 'A'" });
    const sample = await soda({
      $select: "dot_number,legal_name,phy_city,phy_state,phone,email_address,status_code",
      $where: "status_code = 'A' AND phone IS NOT NULL",
      $limit: "1",
    });
    return Response.json({
      ok: true,
      host: DOT_BASE,
      dataset: DOT_DATASET,
      name: meta?.name ?? null,
      rowsUpdatedAt: meta?.rowsUpdatedAt ? new Date(meta.rowsUpdatedAt * 1000).toISOString() : null,
      activeCarriers: Number((count[0] as { n?: string })?.n ?? 0),
      latencyMs: Date.now() - started,
      tokenConfigured: !!process.env.SOCRATA_APP_TOKEN,
      sample: sample[0] ?? null,
    });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e), latencyMs: Date.now() - started }, { status: 502 });
  }
}
