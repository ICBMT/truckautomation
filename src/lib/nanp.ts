// Offline NANP phone structure analysis. No network, no paid lookups.

const STATE_CODES: Record<string, string> = {
  AL: "205 251 256 334 659 938",
  AK: "907",
  AZ: "480 520 602 623 928",
  AR: "479 501 870",
  CA: "209 213 279 310 323 341 408 415 424 442 510 530 559 562 619 626 628 650 657 661 669 707 714 747 760 805 818 820 831 858 909 916 925 949 951",
  CO: "303 719 720 970 983",
  CT: "203 475 860 959",
  DE: "302",
  DC: "202 771",
  FL: "239 305 321 352 386 407 448 561 689 727 754 772 786 813 850 863 904 941 954",
  GA: "229 404 470 478 678 706 762 770 912 943",
  HI: "808",
  ID: "208 986",
  IL: "217 224 309 312 331 447 618 630 708 773 779 815 847 872",
  IN: "219 260 317 463 574 765 812 930",
  IA: "319 515 563 641 712",
  KS: "316 620 785 913",
  KY: "270 364 502 606 859",
  LA: "225 318 337 504 985",
  ME: "207",
  MD: "240 301 410 443 667",
  MA: "339 351 413 508 617 774 781 857 978",
  MI: "231 248 269 313 517 586 616 734 810 906 947 989",
  MN: "218 320 507 612 651 763 952",
  MS: "228 601 662 769",
  MO: "314 417 557 573 636 660 816 975",
  MT: "406",
  NE: "308 402 531",
  NV: "702 725 775",
  NH: "603",
  NJ: "201 551 609 640 732 848 856 862 908 973",
  NM: "505 575",
  NY: "212 315 332 347 516 518 585 607 631 646 680 716 718 838 845 914 917 929 934",
  NC: "252 336 704 743 828 910 919 980 984",
  ND: "701",
  OH: "216 220 234 330 380 419 440 513 567 614 740 937",
  OK: "405 539 580 918",
  OR: "458 503 541 971",
  PA: "215 223 267 272 412 445 484 570 610 717 724 814 835 878",
  RI: "401",
  SC: "803 839 843 854 864",
  SD: "605",
  TN: "423 615 629 731 865 901 931",
  TX: "210 214 254 281 325 346 361 409 430 432 469 512 682 713 726 737 806 817 830 832 903 915 936 940 956 972 979",
  UT: "385 435 801",
  VT: "802",
  VA: "276 434 540 571 703 757 804 948",
  WA: "206 253 360 425 509 564",
  WV: "304 681",
  WI: "262 274 414 534 608 715 920",
  WY: "307",
  PR: "787 939",
};

const AREA_TO_STATE = new Map<string, string>();
for (const [st, codes] of Object.entries(STATE_CODES)) {
  for (const c of codes.split(" ")) AREA_TO_STATE.set(c, st);
}

const TOLL_FREE = new Set(["800", "833", "844", "855", "866", "877", "888"]);
const PERSONAL = new Set(["500", "521", "522", "523", "524", "525", "526", "527", "528", "529", "533", "544", "566", "577", "588", "600"]);
const PREMIUM = new Set(["900", "976"]);
// Canada / Caribbean NANP codes (not US states). Valid numbers, but not a US base.
const NON_US_NANP = new Set(["204", "226", "236", "249", "250", "289", "306", "343", "365", "403", "416", "418", "431", "437", "438", "450", "506", "514", "519", "579", "581", "587", "604", "613", "639", "647", "672", "705", "709", "778", "780", "807", "819", "825", "867", "873", "902", "905"]);

export type PhoneType =
  | "mobile"
  | "landline_or_mobile"
  | "toll_free"
  | "premium"
  | "personal_ivr"
  | "canadian"
  | "invalid"
  | "none";

export type PhoneAnalysis = {
  input: string | null;
  valid: boolean;
  normalized: string | null; // 10 digits
  display: string | null;
  areaCode: string | null;
  areaState: string | null;
  type: PhoneType;
  issues: string[];
};

export function stateForAreaCode(code: string) {
  return AREA_TO_STATE.get(code) ?? null;
}

export function analyzePhone(raw: string | null | undefined, opts: { isCell?: boolean } = {}): PhoneAnalysis {
  const base: PhoneAnalysis = {
    input: raw ?? null,
    valid: false,
    normalized: null,
    display: null,
    areaCode: null,
    areaState: null,
    type: "none",
    issues: [],
  };
  if (!raw || !raw.trim()) return base;

  let digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  if (digits.length !== 10) {
    return { ...base, type: "invalid", issues: [`wrong length (${digits.length} digits)`] };
  }
  const area = digits.slice(0, 3);
  const exch = digits.slice(3, 6);
  const line = digits.slice(6);
  const issues: string[] = [];

  if (!/^[2-9]/.test(area)) issues.push("area code cannot start with 0 or 1");
  if (area[1] === "9" && !TOLL_FREE.has(area) && area !== "900") issues.push("reserved expansion area code");
  if (!/^[2-9]/.test(exch)) issues.push("exchange cannot start with 0 or 1");
  if (exch[1] === "1" && exch[2] === "1") issues.push("N11 exchange is a service code");
  if (exch === "555" && +line >= 100 && +line <= 199) issues.push("reserved 555-01xx fictional range");
  if (/^(\d)\1{9}$/.test(digits)) issues.push("all digits identical");
  if (digits === "1234567890" || line === "0000") issues.push("placeholder pattern");
  if (/^(\d)\1{6}$/.test(exch + line)) issues.push("repeating local number");

  const type = ((): PhoneType => {
    if (TOLL_FREE.has(area)) return "toll_free";
    if (PREMIUM.has(area)) return "premium";
    if (PERSONAL.has(area)) return "personal_ivr";
    if (NON_US_NANP.has(area)) return "canadian";
    return opts.isCell ? "mobile" : "landline_or_mobile";
  })();

  const areaState = AREA_TO_STATE.get(area) ?? null;
  if (!areaState && type === "landline_or_mobile" && !issues.length) issues.push("area code not in the known US map");

  const hardInvalid = issues.some((i) => !i.startsWith("area code not in"));
  return {
    input: raw,
    valid: !hardInvalid,
    normalized: digits,
    display: `(${area}) ${exch}-${line}`,
    areaCode: area,
    areaState,
    type: hardInvalid ? "invalid" : type,
    issues,
  };
}
