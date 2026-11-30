import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { fail, type Ctx } from "./lib/community";
import { MILESTONES, referralSettings } from "./lib/referralConfig";
import { extraOwnedCommunities } from "./lib/rewards";
import {
  hashKey,
  isEmailVerified,
  normalizeEmail,
  normalizeUsername,
  registerIdentityKeys,
  requireIdentityUser,
  validDeviceId,
} from "./lib/tarsid";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const CODE_RE = /^[a-z][a-z0-9_]{2,19}$/;

type Settings = ReturnType<typeof referralSettings>;

/* ───────── abuse checks ───────── */

async function referrerRejectedRecently(ctx: Ctx, referrerId: Id<"users">, since: number, cap: number) {
  const rows = await ctx.db
    .query("referrals")
    .withIndex("by_referrer", (q) => q.eq("referrerId", referrerId).eq("status", "rejected"))
    .order("desc")
    .take(cap + 1);
  return rows.filter((r) => r._creationTime >= since).length;
}

async function isReferrerPaused(ctx: Ctx, referrerId: Id<"users">, s: Settings) {
  return (await referrerRejectedRecently(ctx, referrerId, Date.now() - DAY, s.rejectedBreaker)) >= s.rejectedBreaker;
}

/** Returns an INTERNAL reason (never shown to clients) or null when the referral looks legitimate */
async function fraudReason(
  ctx: Ctx,
  opts: { referrer: Doc<"users">; referred: Doc<"users">; identity: { email?: string }; deviceKey?: string; s: Settings }
): Promise<string | null> {
  const { referrer, referred, identity, deviceKey, s } = opts;

  if (await isReferrerPaused(ctx, referrer._id, s)) return "referrer_paused";

  const recent = await ctx.db
    .query("referrals")
    .withIndex("by_referrer", (q) => q.eq("referrerId", referrer._id))
    .order("desc")
    .take(s.maxNewReferralsPerDay + 1);
  if (recent.filter((r) => r._creationTime >= Date.now() - DAY).length >= s.maxNewReferralsPerDay) return "rate_limited";

  // Email aliases (a+1@gmail.com, a.b@gmail.com…) that point at the referrer's own mailbox
  const myEmailKey = identity.email ? await hashKey(normalizeEmail(identity.email)) : null;
  const referrerKeys = await ctx.db.query("identityKeys").withIndex("by_user", (q) => q.eq("userId", referrer._id)).take(20);
  const referrerEmailKey = referrerKeys.find((k) => k.kind === "email")?.key ?? (referrer.email ? await hashKey(normalizeEmail(referrer.email)) : null);
  if (myEmailKey && referrerEmailKey && myEmailKey === referrerEmailKey) return "same_email";

  // Another account already uses this mailbox
  if (myEmailKey) {
    const sameMail = await ctx.db.query("identityKeys").withIndex("by_key", (q) => q.eq("kind", "email").eq("key", myEmailKey)).take(10);
    if (sameMail.some((k) => k.userId !== referred._id)) return "duplicate_account";
  }

  // Same browser/device as the referrer or as another account referred by them
  if (deviceKey) {
    const sameDevice = await ctx.db.query("identityKeys").withIndex("by_key", (q) => q.eq("kind", "device").eq("key", deviceKey)).take(20);
    const others = [...new Set(sameDevice.map((k) => k.userId).filter((id) => id !== referred._id))];
    if (others.includes(referrer._id)) return "same_device_as_referrer";
    if (others.length >= s.maxAccountsPerDevice) return "device_limit";
    for (const id of others) {
      const prior = await ctx.db.query("referrals").withIndex("by_referred", (q) => q.eq("referredUserId", id)).unique();
      if (prior && prior.referrerId === referrer._id) return "same_device_as_other_referral";
    }
  }
  return null;
}

/* ───────── activity / rewards ───────── */

async function activityCount(ctx: Ctx, userId: Id<"users">, needed: number) {
  if (needed <= 0) return 0;
  const [dm, community] = await Promise.all([
    ctx.db.query("messages").withIndex("by_sender", (q) => q.eq("senderId", userId)).take(needed + 5),
    ctx.db.query("communityMessages").withIndex("by_sender", (q) => q.eq("senderId", userId)).take(needed + 5),
  ]);
  return dm.filter((m) => !m.isDeleted).length + community.filter((m) => !m.isDeleted).length;
}

/** Grant every milestone the referrer has reached (idempotent; keyed by user + milestone id) */
export async function grantDueRewards(ctx: Ctx & { db: import("./_generated/server").MutationCtx["db"] }, userId: Id<"users">) {
  const qualified = await ctx.db.query("referrals").withIndex("by_referrer", (q) => q.eq("referrerId", userId).eq("status", "qualified")).take(1001);
  const granted: string[] = [];
  for (const m of MILESTONES) {
    if (qualified.length < m.count) continue;
    const has = await ctx.db.query("referralRewards").withIndex("by_user_milestone", (q) => q.eq("userId", userId).eq("milestoneId", m.id)).unique();
    if (has) continue;
    await ctx.db.insert("referralRewards", { userId, milestoneId: m.id, grantedAt: Date.now(), reward: m.reward });
    granted.push(m.id);
  }
  return granted;
}

/* ───────── public: who is inviting me? (landing page) ───────── */

export const previewCode = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const s = referralSettings();
    const handle = normalizeUsername(code).slice(0, 40);
    if (!s.enabled || !CODE_RE.test(handle)) return { valid: false as const };
    const referrer = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", handle)).unique();
    if (!referrer || (await isReferrerPaused(ctx, referrer._id, s))) return { valid: false as const };
    const hidden = (referrer.profileVisibility ?? "public") === "members"; // respect their privacy choice
    return {
      valid: true as const,
      username: referrer.username!,
      name: hidden ? null : referrer.name,
      imageUrl: hidden ? null : referrer.imageUrl ?? null,
    };
  },
});

/* ───────── attribution (the referred user, signed in, claims who invited them — once) ───────── */

export const attribute = mutation({
  args: { code: v.string(), deviceId: v.optional(v.string()) },
  handler: async (ctx, { code, deviceId }) => {
    const s = referralSettings();
    const { user: me, identity } = await requireIdentityUser(ctx);
    if (!s.enabled) return { status: "disabled" as const };

    // Immutable: whoever attributed this account first (or whichever outcome) stands. Nobody else can call this for me.
    const existing = await ctx.db.query("referrals").withIndex("by_referred", (q) => q.eq("referredUserId", me._id)).unique();
    if (existing) return { status: existing.status };

    const handle = normalizeUsername(code).slice(0, 40);
    if (!CODE_RE.test(handle)) return { status: "invalid_code" as const };

    // Only brand-new accounts can be referred (stops existing users farming referrals)
    if (Date.now() - me._creationTime > s.attributionWindowHours * HOUR) return { status: "too_late" as const };

    const referrer = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", handle)).unique();
    if (!referrer || referrer._id === me._id) return { status: "invalid_code" as const };

    const keys = await registerIdentityKeys(ctx, me._id, identity, deviceId);
    const deviceKey = keys.find((k) => k.kind === "device")?.key;
    const reason = await fraudReason(ctx, { referrer, referred: me, identity, deviceKey, s });

    await ctx.db.insert("referrals", {
      referrerId: referrer._id,
      referredUserId: me._id,
      code: handle,
      status: reason ? "rejected" : "pending",
      rejectReason: reason ?? undefined,
    });
    return { status: reason ? ("rejected" as const) : ("pending" as const) };
  },
});

/* ───────── qualification (rewards only follow verified, active, non-fraudulent accounts) ───────── */

export const checkQualification = mutation({
  args: {},
  handler: async (ctx) => {
    const s = referralSettings();
    const { user: me, identity } = await requireIdentityUser(ctx);
    const ref = await ctx.db.query("referrals").withIndex("by_referred", (q) => q.eq("referredUserId", me._id)).unique();
    if (!ref) return { status: "none" as const, missing: [] as string[] };
    if (ref.status !== "pending") return { status: ref.status, missing: [] as string[] };

    const missing: string[] = [];
    if (s.requireVerifiedEmail && !isEmailVerified(identity)) missing.push("verified_email");
    if (!me.username) missing.push("tars_id");
    if (Date.now() - me._creationTime < s.minAccountAgeMinutes * 60_000) missing.push("account_age");
    if ((await activityCount(ctx, me._id, s.minMessages)) < s.minMessages) missing.push("activity");
    if (missing.length) return { status: "pending" as const, missing };

    const referrer = await ctx.db.get(ref.referrerId);
    if (!referrer || (await isReferrerPaused(ctx, referrer._id, s))) {
      await ctx.db.patch(ref._id, { status: "rejected", rejectReason: "referrer_unavailable" });
      return { status: "rejected" as const, missing: [] as string[] };
    }
    await ctx.db.patch(ref._id, { status: "qualified", qualifiedAt: Date.now() });
    await grantDueRewards(ctx as never, referrer._id);
    return { status: "qualified" as const, missing: [] as string[] };
  },
});

/** The referred user's own view: who invited me? (private to me) */
export const myAttribution = query({
  args: {},
  handler: async (ctx) => {
    const { user: me } = await requireIdentityUser(ctx);
    const ref = await ctx.db.query("referrals").withIndex("by_referred", (q) => q.eq("referredUserId", me._id)).unique();
    if (!ref || ref.status === "rejected") return null; // never reveal fraud outcomes
    const referrer = await ctx.db.get(ref.referrerId);
    return referrer ? { username: referrer.username ?? null, name: referrer.name, imageUrl: referrer.imageUrl ?? null, status: ref.status } : null;
  },
});

/* ───────── referrer dashboard (private: only ever your own numbers) ───────── */

export const getDashboard = query({
  args: {},
  handler: async (ctx) => {
    const { user: me } = await requireIdentityUser(ctx);
    const s = referralSettings();
    if (!me.username) return { status: "needs_username" as const };

    const all = await ctx.db.query("referrals").withIndex("by_referrer", (q) => q.eq("referrerId", me._id)).order("desc").take(1000);
    const counted = all.filter((r) => r.status !== "rejected");
    const qualified = all.filter((r) => r.status === "qualified").length;
    const rewards = await ctx.db.query("referralRewards").withIndex("by_user", (q) => q.eq("userId", me._id)).take(50);
    const grantedAt = new Map(rewards.map((r) => [r.milestoneId, r.grantedAt]));

    // Registrations per day for the last 30 days
    const today = new Date();
    const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - 29 * DAY;
    const series = Array.from({ length: 30 }, (_, i) => ({ date: new Date(start + i * DAY).toISOString().slice(0, 10), count: 0 }));
    for (const r of counted) {
      const idx = Math.floor((r._creationTime - start) / DAY);
      if (idx >= 0 && idx < 30) series[idx].count++;
    }

    const milestones = MILESTONES.map((m) => ({
      id: m.id,
      count: m.count,
      title: m.title,
      description: m.description,
      reward: m.reward,
      unlocked: grantedAt.has(m.id),
      grantedAt: grantedAt.get(m.id) ?? null,
      progress: Math.min(1, qualified / m.count),
    }));
    const next = milestones.find((m) => !m.unlocked) ?? null;

    const recent = await Promise.all(
      counted.slice(0, 10).map(async (r) => {
        const u = await ctx.db.get(r.referredUserId);
        return { name: u?.name ?? "New member", username: u?.username ?? null, imageUrl: u?.imageUrl ?? null, status: r.status as "pending" | "qualified", joinedAt: r._creationTime };
      })
    );

    return {
      status: "ok" as const,
      code: me.username,
      enabled: s.enabled,
      counts: {
        registered: counted.length,
        qualified,
        pending: counted.length - qualified,
        notCounted: all.length - counted.length, // no reasons are disclosed
      },
      extraCommunities: await extraOwnedCommunities(ctx, me._id),
      series,
      milestones,
      next,
      recent,
      rules: { requireVerifiedEmail: s.requireVerifiedEmail, minMessages: s.minMessages, minAccountAgeMinutes: s.minAccountAgeMinutes },
    };
  },
});

/** Pick up milestones added to the config after someone already qualified for them (computed server-side from the DB) */
export const syncRewards = mutation({
  args: {},
  handler: async (ctx) => {
    const { user: me } = await requireIdentityUser(ctx);
    return { granted: await grantDueRewards(ctx as never, me._id) };
  },
});
