import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { USERNAME_RULES, normalizeUsername, usernameProblem } from "@/convex/lib/tarsid";

export { USERNAME_RULES, BIO_MAX, DISPLAY_NAME, normalizeUsername, usernameProblem } from "@/convex/lib/tarsid";

export type Relation = Extract<FunctionReturnType<typeof api.profiles.getPublicProfile>, { status: "ok" }>["viewer"] extends infer V
  ? V extends { relation: infer R } ? R : never
  : never;
export type PersonResult = FunctionReturnType<typeof api.profiles.search>[number];
export type Dashboard = Extract<FunctionReturnType<typeof api.referrals.getDashboard>, { status: "ok" }>;

const origin = () => (typeof window === "undefined" ? "" : window.location.origin);
export const profileUrl = (username: string) => `${origin()}/u/${username}`;
export const inviteUrl = (username: string) => `${origin()}/join?ref=${username}`;

/** Friendly Tars ID ideas from someone's name — the server still validates and checks availability */
export function suggestUsernames(name: string, email?: string): string[] {
  const clean = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^[0-9_]+/, "");
  const first = clean(name.split(" ")[0] ?? "");
  const full = clean(name);
  const mail = clean((email ?? "").split("@")[0] ?? "");
  const ideas = [first, full, mail, first && `${first}_chat`, first && `the_${first}`].filter(Boolean) as string[];
  return [...new Set(ideas.map((i) => i.slice(0, USERNAME_RULES.max).replace(/_+$/, "")))].filter((i) => !usernameProblem(i)).slice(0, 4);
}

/* ───────── browser-side helpers for the referral flow ───────── */

const REF_KEY = "tars_ref";
const DEVICE_KEY = "tars_device";

export function storeReferral(code: string) {
  try { localStorage.setItem(REF_KEY, normalizeUsername(code)); } catch {}
}
export function readReferral(): string | null {
  try { return localStorage.getItem(REF_KEY); } catch { return null; }
}
export function clearReferral() {
  try { localStorage.removeItem(REF_KEY); } catch {}
}

/** A random id kept in this browser; the server only ever stores a one-way hash (duplicate-account signal) */
export function getDeviceId(): string | undefined {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return undefined;
  }
}
