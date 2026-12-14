import dns from "node:dns/promises";

const RESERVED_TLDS = new Set(["test", "example", "invalid", "localhost", "local", "internal", "lan"]);
const DISPOSABLE = new Set([
  "mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com", "temp-mail.org",
  "yopmail.com", "trashmail.com", "sharklasers.com", "getnada.com", "throwawaymail.com",
  "maildrop.cc", "dispostable.com", "fakeinbox.com", "mailnesia.com",
]);
const FREE = new Set([
  "gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "aol.com", "icloud.com", "live.com",
  "msn.com", "comcast.net", "att.net", "sbcglobal.net", "verizon.net", "protonmail.com",
  "me.com", "mail.com", "ymail.com", "bellsouth.net", "cox.net",
]);
const ROLE = new Set([
  "info", "admin", "sales", "support", "contact", "office", "dispatch", "billing", "accounting",
  "operations", "ops", "hr", "noreply", "no-reply", "postmaster", "webmaster", "service", "mail", "safety",
]);

export type EmailStatus = "valid" | "role" | "free" | "disposable" | "typo" | "invalid" | "no_mx" | "none";
export type EmailAnalysis = {
  email: string | null;
  status: EmailStatus;
  role: boolean;
  free: boolean;
  suggestion: string | null;
  issues: string[];
};

function lev(a: string, b: string) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
    {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
    }
  return dp[a.length][b.length];
}

export function analyzeEmail(raw: string | null | undefined): EmailAnalysis {
  const empty: EmailAnalysis = { email: null, status: "none", role: false, free: false, suggestion: null, issues: [] };
  if (!raw || !raw.trim()) return empty;
  const email = raw.trim().toLowerCase();
  const out: EmailAnalysis = { ...empty, email };
  const bad = (msg: string): EmailAnalysis => ({ ...out, status: "invalid", issues: [msg] });

  if (email.length > 254) return bad("longer than 254 characters");
  const m = /^([a-z0-9._%+'-]+)@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/.exec(email);
  if (!m) return bad("bad syntax");
  const [, local, domain] = m;
  if (local.length > 64) return bad("local part over 64 characters");
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return bad("bad dots in local part");
  const tld = domain.split(".").pop()!;
  if (RESERVED_TLDS.has(tld) || domain === "example.com") return bad("reserved domain");
  if (tld.length < 2) return bad("tld too short");
  if (/^(none|noemail|na|n\/a|test|x+)@/.test(email)) return bad("placeholder address");

  if (DISPOSABLE.has(domain)) return { ...out, status: "disposable", issues: ["disposable provider"] };

  for (const f of FREE) {
    if (f !== domain && Math.abs(f.length - domain.length) <= 1 && lev(f, domain) === 1 && !FREE.has(domain)) {
      return { ...out, status: "typo", suggestion: `${local}@${f}`, issues: [`looks like a typo of ${f}`] };
    }
  }
  const role = ROLE.has(local.split(/[+.]/)[0]);
  const free = FREE.has(domain);
  const status: EmailStatus = role ? "role" : free ? "free" : "valid";
  return { ...out, status, role, free, issues: role ? ["role inbox"] : [] };
}

const mxCache = new Map<string, { v: "ok" | "none" | "unchecked"; at: number }>();
const TTL = 6 * 3600 * 1000;

export async function checkMx(email: string | null): Promise<"ok" | "none" | "unchecked"> {
  if (!email || process.env.ENABLE_DNS_CHECKS === "false") return "unchecked";
  const domain = email.split("@")[1];
  if (!domain) return "none";
  const hit = mxCache.get(domain);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  let v: "ok" | "none" | "unchecked" = "unchecked";
  const timeout = <T,>(p: Promise<T>) =>
    Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 3000))]);
  try {
    const mx = await timeout(dns.resolveMx(domain));
    v = mx.length ? "ok" : "none";
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "ENOTFOUND" || code === "ENODATA") {
      try {
        const a = await timeout(dns.resolve4(domain));
        v = a.length ? "ok" : "none";
      } catch (e2) {
        const c2 = (e2 as NodeJS.ErrnoException).code;
        v = c2 === "ENOTFOUND" || c2 === "ENODATA" ? "none" : "unchecked";
      }
    }
  }
  if (v !== "unchecked") mxCache.set(domain, { v, at: Date.now() });
  return v;
}
