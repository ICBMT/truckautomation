import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { jobs } from "@/db/schema";
import { fetchPage, normalizeRow } from "./dot";
import { upsertAndScore } from "./pipeline";

export type HarvestParams = {
  states: string[];
  targetCount: number; // 0 = unlimited
  continuous: boolean;
  activeOnly: boolean;
  forHireOnly: boolean;
  requireContact: boolean;
};

const g = globalThis as typeof globalThis & { __truckautoRunning?: Set<number> };
const running = (g.__truckautoRunning ??= new Set<number>());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PAGE = Math.min(2000, Math.max(50, Number(process.env.DOT_PAGE_SIZE || 500)));

export async function startJob(p: HarvestParams) {
  const [job] = await db
    .insert(jobs)
    .values({ provider: "dot_census", status: "queued", params: p as unknown as Record<string, unknown> })
    .returning();
  running.add(job.id);
  void runJob(job.id, p).finally(() => running.delete(job.id));
  return job;
}

export async function reapOrphans() {
  const live = await db.select({ id: jobs.id }).from(jobs).where(inArray(jobs.status, ["running", "queued"]));
  const dead = live.map((j) => j.id).filter((id) => !running.has(id));
  if (dead.length) {
    await db
      .update(jobs)
      .set({ status: "failed", finishedAt: new Date() })
      .where(inArray(jobs.id, dead));
  }
}

async function runJob(id: number, p: HarvestParams) {
  const lines: string[] = [];
  const counts = { scanned: 0, created: 0, updated: 0, skipped: 0, errors: 0 };
  const log = (m: string) => {
    lines.push(`${new Date().toISOString().slice(11, 19)}  ${m}`);
    if (lines.length > 200) lines.shift();
  };
  const save = (extra: Partial<typeof jobs.$inferInsert> = {}) =>
    db.update(jobs).set({ ...counts, log: [...lines], ...extra }).where(eq(jobs.id, id));
  const stopped = async () => {
    const [j] = await db.select({ s: jobs.stopRequested }).from(jobs).where(eq(jobs.id, id));
    return !!j?.s;
  };

  try {
    await save({ status: "running" });
    log(`harvest started — states: ${p.states.length ? p.states.join(", ") : "ALL"}, target: ${p.targetCount || "unlimited"}${p.continuous ? ", continuous" : ""}`);
    let after = 0;
    let finalStatus: "completed" | "stopped" = "completed";

    outer: for (;;) {
      if (await stopped()) { finalStatus = "stopped"; break; }
      const rows = await fetchPage(
        { after, limit: PAGE, states: p.states, activeOnly: p.activeOnly, forHireOnly: p.forHireOnly, requireContact: p.requireContact },
        (m) => { log(m); void save(); },
      );
      log(`page after DOT ${after}: ${rows.length} rows`);

      const queue = [...rows];
      const worker = async () => {
        for (let r = queue.shift(); r; r = queue.shift()) {
          counts.scanned++;
          const rec = normalizeRow(r);
          if (!rec) { counts.skipped++; continue; }
          try {
            const res = await upsertAndScore(rec);
            if (res.inserted) counts.created++; else counts.updated++;
          } catch (e) {
            counts.errors++;
            if (counts.errors <= 5) log(`error on DOT ${rec.dotNumber}: ${e instanceof Error ? e.message : e}`);
          }
        }
      };
      await Promise.all(Array.from({ length: 8 }, worker));
      if (rows.length) after = Number(rows[rows.length - 1].dot_number) || after;
      await save();

      if (p.targetCount && counts.created + counts.updated >= p.targetCount) {
        log(`target of ${p.targetCount} reached`);
        break;
      }
      if (rows.length < PAGE) {
        if (!p.continuous) { log("source exhausted"); break; }
        log("end of source — continuous mode, sleeping 60s before looping");
        await save();
        for (let i = 0; i < 12; i++) {
          await sleep(5000);
          if (await stopped()) { finalStatus = "stopped"; break outer; }
        }
        after = 0;
      }
    }
    log(finalStatus === "stopped" ? "stopped by user" : "done");
    await save({ status: finalStatus, finishedAt: new Date() });
  } catch (e) {
    log(`FAILED: ${e instanceof Error ? e.message : e}`);
    await save({ status: "failed", finishedAt: new Date() });
  }
}
