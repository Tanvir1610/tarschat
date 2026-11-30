import { v } from "convex/values";

/**
 * ─────────────────────────  REFERRAL CONFIGURATION  ─────────────────────────
 * Edit MILESTONES to change rewards. Tunables below can also be overridden per
 * deployment with environment variables, e.g.
 *     npx convex env set REFERRAL_MIN_MESSAGES 5
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type Reward =
  | { kind: "badge"; badge: string; label: string }
  | { kind: "extra_communities"; amount: number };

export interface Milestone {
  id: string; // stable id — never reuse or rename once rewards were granted
  count: number; // number of QUALIFIED referrals needed
  title: string;
  description: string;
  reward: Reward;
}

export const MILESTONES: Milestone[] = [
  { id: "first-friend", count: 1, title: "First Friend", description: "Your first friend joined and got active.", reward: { kind: "badge", badge: "connector", label: "Connector" } },
  { id: "circle-of-5", count: 5, title: "Inner Circle", description: "Five friends are chatting on TarsChat.", reward: { kind: "extra_communities", amount: 1 } },
  { id: "squad-10", count: 10, title: "Squad Leader", description: "Ten friends — you're building a community.", reward: { kind: "badge", badge: "ambassador", label: "Ambassador" } },
  { id: "network-25", count: 25, title: "Network Builder", description: "Twenty-five active friends.", reward: { kind: "extra_communities", amount: 2 } },
  { id: "legend-50", count: 50, title: "TarsChat Legend", description: "Fifty friends. Truly legendary.", reward: { kind: "badge", badge: "legend", label: "Legend" } },
];

export const rewardValidator = v.union(
  v.object({ kind: v.literal("badge"), badge: v.string(), label: v.string() }),
  v.object({ kind: v.literal("extra_communities"), amount: v.number() })
);

const num = (name: string, fallback: number) => {
  const raw = process.env[name];
  const n = raw === undefined || raw === "" ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
const bool = (name: string, fallback: boolean) => {
  const raw = process.env[name]?.toLowerCase();
  return raw === undefined || raw === "" ? fallback : !["0", "false", "no", "off"].includes(raw);
};

/** Read at call time so `npx convex env set …` takes effect without a redeploy */
export function referralSettings() {
  return {
    enabled: bool("REFERRALS_ENABLED", true),
    /** A new account can only be attributed to a referrer within this many hours of signing up */
    attributionWindowHours: num("REFERRAL_ATTRIBUTION_WINDOW_HOURS", 24),
    /** A referral only counts after the friend is genuinely active: */
    requireVerifiedEmail: bool("REFERRAL_REQUIRE_VERIFIED_EMAIL", true),
    minAccountAgeMinutes: num("REFERRAL_MIN_ACCOUNT_AGE_MINUTES", 10),
    minMessages: num("REFERRAL_MIN_MESSAGES", 3),
    /** Abuse limits */
    maxNewReferralsPerDay: num("REFERRAL_MAX_PER_DAY", 20),
    rejectedBreaker: num("REFERRAL_REJECTED_BREAKER", 10), // this many rejections in 24h pauses the referrer
    maxAccountsPerDevice: num("REFERRAL_MAX_ACCOUNTS_PER_DEVICE", 2),
  };
}
