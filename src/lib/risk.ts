// Contactability engine — pure functions, fully auditable factor breakdown.
import { analyzePhone, type PhoneType } from "./nanp";
import { analyzeEmail } from "./email";
import type { Factor } from "@/db/schema";

export type Tier = "reach_now" | "worth_a_try" | "long_shot" | "dont_contact";
export type Channel = "phone" | "email" | "none";

export type ScoreInput = {
  phone: string | null;
  cell: string | null;
  email: string | null;
  state: string | null;
  usdotStatus: string | null;
  mcStatus: string | null;
  outOfService: boolean;
  mcs150Date: string | null;
  fleetSize: number;
  officer: string | null;
  emailMx: "ok" | "none" | "unchecked";
};

export type CallLite = { channel: string; outcome: string };

export type ScoreResult = {
  score: number;
  tier: Tier;
  bestChannel: Channel;
  confidence: number;
  factors: Factor[];
  phoneScore: number;
  emailScore: number;
  phoneType: PhoneType;
  phoneNormalized: string | null;
  phoneValid: boolean;
  emailStatus: string;
};

export const TIER_LABEL: Record<Tier, string> = {
  reach_now: "Reach now",
  worth_a_try: "Worth a try",
  long_shot: "Long shot",
  dont_contact: "Don't contact",
};

export function tierFor(score: number): Tier {
  if (score >= 60) return "reach_now";
  if (score >= 35) return "worth_a_try";
  if (score >= 15) return "long_shot";
  return "dont_contact";
}

export const LIVE_OUTCOMES = ["answered", "interested", "booked", "not_interested", "replied"];
export const DEAD_OUTCOMES = ["wrong_number", "disconnected", "bounced"];
export const SOFT_OUTCOMES = ["voicemail", "no_answer"];

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

export function parseMcs150(s: string | null): Date | null {
  if (!s) return null;
  const compact = /^(\d{4})(\d{2})(\d{2})(?:\D|$)/.exec(s.trim());
  if (compact) {
    const d = new Date(Date.UTC(+compact[1], +compact[2] - 1, +compact[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

export function monthsSince(d: Date | null) {
  if (!d) return null;
  return (Date.now() - d.getTime()) / (30.44 * 86400000);
}

export function scoreCarrier(c: ScoreInput, sharedPhones: number, calls: CallLite[]): ScoreResult {
  const factors: Factor[] = [];
  const acceptLandlines = process.env.ACCEPT_LANDLINES !== "false";
  const months = monthsSince(parseMcs150(c.mcs150Date));

  // ---- PHONE
  const primary = c.cell && c.cell.trim() ? analyzePhone(c.cell, { isCell: true }) : analyzePhone(c.phone);
  const fallback = c.cell ? analyzePhone(c.phone) : null;
  const ph = primary.valid || !fallback?.valid ? primary : fallback;
  let phoneScore = 0;
  if (ph.type === "none") {
    factors.push({ label: "Phone", delta: 0, note: "no phone on record" });
  } else if (!ph.valid) {
    factors.push({ label: "Phone structure", delta: 0, note: ph.issues.join("; ") || "invalid" });
  } else {
    phoneScore = 55;
    factors.push({ label: "Phone structure", delta: 55, note: `valid NANP ${ph.display}` });
    const typeDelta: Partial<Record<PhoneType, number>> = {
      mobile: 20,
      landline_or_mobile: acceptLandlines ? 5 : -10,
      toll_free: -30,
      personal_ivr: -35,
      premium: -55,
      canadian: -20,
    };
    const td = typeDelta[ph.type] ?? 0;
    phoneScore += td;
    factors.push({ label: "Line class", delta: td, note: ph.type.replace(/_/g, " ") });
    if (ph.areaState && c.state && ph.areaState !== c.state.toUpperCase()) {
      phoneScore -= 8;
      factors.push({ label: "Area code mismatch", delta: -8, note: `${ph.areaCode} is ${ph.areaState}, base is ${c.state}` });
    }
    if (sharedPhones > 0) {
      const d = -Math.min(25, 8 * sharedPhones);
      phoneScore += d;
      factors.push({ label: "Shared number", delta: d, note: `${sharedPhones} other carrier(s) list the same number` });
    }
    if (months !== null && months > 24) {
      const d = -Math.min(20, Math.round(((months - 24) / 12) * 4));
      if (d) {
        phoneScore += d;
        factors.push({ label: "Number age", delta: d, note: `record last filed ${Math.round(months)} months ago — reassignment risk` });
      }
    }
    const phoneCalls = calls.filter((x) => x.channel !== "email");
    const live = phoneCalls.filter((x) => LIVE_OUTCOMES.includes(x.outcome)).length;
    const dead = phoneCalls.filter((x) => DEAD_OUTCOMES.includes(x.outcome)).length;
    const soft = phoneCalls.filter((x) => SOFT_OUTCOMES.includes(x.outcome)).length;
    if (live) {
      const d = Math.min(30, 15 * live);
      phoneScore += d;
      factors.push({ label: "Your call log", delta: d, note: `${live} human answer(s) logged` });
    }
    if (dead) {
      const d = -40 * Math.min(dead, 2);
      phoneScore += d;
      factors.push({ label: "Your call log", delta: d, note: `${dead} wrong/disconnected outcome(s)` });
    }
    if (soft) {
      const d = -Math.min(12, 4 * soft);
      phoneScore += d;
      factors.push({ label: "Your call log", delta: d, note: `${soft} unanswered attempt(s)` });
    }
    phoneScore = clamp(phoneScore);
  }

  // ---- EMAIL
  const em = analyzeEmail(c.email);
  let emailScore = 0;
  if (em.status === "none") {
    factors.push({ label: "Email", delta: 0, note: "no email on record" });
  } else {
    const base: Record<string, number> = { valid: 65, free: 55, role: 45, disposable: 5, typo: 8, invalid: 0, no_mx: 3 };
    emailScore = base[em.status] ?? 0;
    factors.push({
      label: "Email analysis",
      delta: emailScore,
      note: `${em.status}${em.issues.length ? " — " + em.issues.join("; ") : ""}${em.suggestion ? ` (did you mean ${em.suggestion}?)` : ""}`,
    });
    if (emailScore > 10) {
      if (c.emailMx === "ok") {
        emailScore += 15;
        factors.push({ label: "MX record", delta: 15, note: "domain accepts mail" });
      } else if (c.emailMx === "none") {
        emailScore = 3;
        factors.push({ label: "MX record", delta: -emailScore, note: "domain has no mail server" });
      } else {
        factors.push({ label: "MX record", delta: 0, note: "not checked" });
      }
    }
    const emailCalls = calls.filter((x) => x.channel === "email");
    if (emailCalls.some((x) => x.outcome === "bounced")) {
      emailScore = 0;
      factors.push({ label: "Your call log", delta: -50, note: "email bounced" });
    } else if (emailCalls.some((x) => LIVE_OUTCOMES.includes(x.outcome))) {
      emailScore += 20;
      factors.push({ label: "Your call log", delta: 20, note: "email replied" });
    }
    emailScore = clamp(emailScore);
  }

  // ---- COMPANY
  let companyDelta = 0;
  let cap = 100;
  if (c.usdotStatus && c.usdotStatus !== "A") {
    cap = Math.min(cap, 10);
    factors.push({ label: "Company", delta: -100, note: "USDOT number inactive — dead company" });
  }
  if (c.outOfService) {
    cap = Math.min(cap, 5);
    factors.push({ label: "Company", delta: -100, note: "out-of-service order" });
  }
  if (c.mcStatus === "I") {
    cap = Math.min(cap, 15);
    factors.push({ label: "Operating authority", delta: -85, note: "MC authority inactive" });
  } else if (!c.mcStatus) {
    companyDelta -= 4;
    factors.push({ label: "Operating authority", delta: -4, note: "no MC docket on file (may be private / intrastate)" });
  }
  if (months !== null) {
    if (months > 48) {
      companyDelta -= 15;
      factors.push({ label: "MCS-150 staleness", delta: -15, note: `filed ${Math.round(months)} months ago (24-month cycle)` });
    } else if (months > 24) {
      companyDelta -= 8;
      factors.push({ label: "MCS-150 staleness", delta: -8, note: `filed ${Math.round(months)} months ago (24-month cycle)` });
    }
  }
  if (c.fleetSize <= 0) {
    companyDelta -= 5;
    factors.push({ label: "Fleet", delta: -5, note: "no power units reported" });
  } else if (c.fleetSize >= 6) {
    companyDelta += 3;
    factors.push({ label: "Fleet", delta: 3, note: `${c.fleetSize} power units` });
  }

  const hi = Math.max(phoneScore, emailScore);
  const lo = Math.min(phoneScore, emailScore);
  const combined = hi > 0 ? hi + 0.12 * lo + companyDelta : 0;
  const score = Math.round(clamp(Math.min(combined, cap)));

  let confidence = 30;
  if (ph.valid) confidence += 20;
  if (em.status !== "none" && em.status !== "invalid") confidence += 10;
  if (c.emailMx !== "unchecked" && c.email) confidence += 5;
  if (months !== null && months <= 24) confidence += 15;
  if (c.officer) confidence += 5;
  if (c.mcStatus) confidence += 5;
  confidence += Math.min(15, calls.length * 5);

  return {
    score,
    tier: tierFor(score),
    bestChannel: hi <= 0 ? "none" : phoneScore >= emailScore ? "phone" : "email",
    confidence: clamp(confidence),
    factors,
    phoneScore,
    emailScore,
    phoneType: ph.type,
    phoneNormalized: ph.normalized,
    phoneValid: ph.valid,
    emailStatus: em.status === "valid" || em.status === "free" || em.status === "role"
      ? c.emailMx === "none" ? "no_mx" : em.status
      : em.status,
  };
}
