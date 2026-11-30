import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { fail, cleanName, type Ctx } from "./lib/community";
import {
  BIO_MAX,
  DISPLAY_NAME,
  cleanUsername,
  normalizeUsername,
  registerIdentityKeys,
  requireIdentityUser,
  tokenPictureUrl,
  usernameProblem,
} from "./lib/tarsid";

const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;

/* ───────── relationships (computed once per query, not once per person) ───────── */

export type Relation =
  | { kind: "none" }
  | { kind: "connected"; conversationId: Id<"conversations"> }
  | { kind: "requested" } // I asked them
  | { kind: "incoming" }; // they asked me

async function relationships(ctx: Ctx, meId: Id<"users">) {
  const connected = new Map<string, Id<"conversations">>();
  for (const c of await ctx.db.query("conversations").collect()) {
    if (c.type !== "direct" || !c.memberIds.includes(meId)) continue;
    const other = c.memberIds.find((id) => id !== meId);
    if (other) connected.set(other, c._id);
  }
  const now = Date.now();
  const live = (r: Doc<"chatRequests">) => r.status === "pending" && r.expiresAt > now;
  const sent = new Map<string, Doc<"chatRequests">>();
  const received = new Map<string, Doc<"chatRequests">>();
  for (const r of await ctx.db.query("chatRequests").withIndex("by_sender", (q) => q.eq("senderId", meId)).collect()) {
    if (live(r)) sent.set(r.receiverId, r);
  }
  for (const r of await ctx.db.query("chatRequests").withIndex("by_receiver", (q) => q.eq("receiverId", meId)).collect()) {
    if (live(r)) received.set(r.senderId, r);
  }
  return { connected, sent, received };
}

const relationOf = (rel: Awaited<ReturnType<typeof relationships>>, userId: Id<"users">): Relation => {
  const convo = rel.connected.get(userId);
  if (convo) return { kind: "connected", conversationId: convo };
  if (rel.received.has(userId)) return { kind: "incoming" };
  if (rel.sent.has(userId)) return { kind: "requested" };
  return { kind: "none" };
};

async function badgesFor(ctx: Ctx, userId: Id<"users">) {
  const rewards = await ctx.db.query("referralRewards").withIndex("by_user", (q) => q.eq("userId", userId)).take(50);
  return rewards.flatMap((r) => (r.reward.kind === "badge" ? [{ badge: r.reward.badge, label: r.reward.label }] : []));
}

/* ───────── Tars ID registration ───────── */

export const isUsernameAvailable = query({
  args: { username: v.string() },
  handler: async (ctx, { username }) => {
    await requireIdentityUser(ctx);
    const problem = usernameProblem(username);
    if (problem) return { available: false, reason: problem };
    const taken = await ctx.db
      .query("users")
      .withIndex("by_username", (q) => q.eq("username", normalizeUsername(username)))
      .unique();
    return taken ? { available: false, reason: "That Tars ID is taken." } : { available: true, reason: null };
  },
});

/** Claim your Tars ID. It can be claimed once and never changed (referral links depend on it). */
export const claimUsername = mutation({
  args: { username: v.string(), deviceId: v.optional(v.string()) },
  handler: async (ctx, { username, deviceId }) => {
    const { user, identity } = await requireIdentityUser(ctx);
    if (user.username) fail("CONFLICT", "You already have a Tars ID and it can't be changed.");
    const clean = cleanUsername(username);

    // Transactional: this check-then-write cannot race with another claim
    const taken = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", clean)).unique();
    if (taken) fail("CONFLICT", "That Tars ID is taken.");

    await ctx.db.patch(user._id, {
      username: clean,
      usernameClaimedAt: Date.now(),
      searchable: true,
      profileVisibility: "public",
    });
    await registerIdentityKeys(ctx, user._id, identity, deviceId);
    return { username: clean };
  },
});

/* ───────── my profile ───────── */

export const getMyProfile = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await requireIdentityUser(ctx);
    return {
      username: user.username ?? null,
      name: user.name,
      bio: user.bio ?? "",
      imageUrl: user.imageUrl ?? null,
      searchable: user.searchable !== false,
      profileVisibility: user.profileVisibility ?? ("public" as const),
      badges: await badgesFor(ctx, user._id),
    };
  },
});

/** Only the signed-in user can change their own profile — identity comes from the token, not from an argument */
export const updateProfile = mutation({
  args: {
    name: v.optional(v.string()),
    bio: v.optional(v.string()),
    searchable: v.optional(v.boolean()),
    profileVisibility: v.optional(v.union(v.literal("public"), v.literal("members"))),
    /** Refresh my avatar from my verified sign-in profile (the URL comes from the token, never from the client) */
    syncPhoto: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { user, identity } = await requireIdentityUser(ctx);
    const patch: Partial<Doc<"users">> = {};
    if (args.name !== undefined) patch.name = cleanName(args.name, "Display name", DISPLAY_NAME.min, DISPLAY_NAME.max);
    if (args.bio !== undefined) {
      const bio = args.bio.trim();
      if (bio.length > BIO_MAX) fail("INVALID", `Bio must be ${BIO_MAX} characters or fewer.`);
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(bio)) fail("INVALID", "Bio contains invalid characters.");
      patch.bio = bio;
    }
    const picture = tokenPictureUrl(identity);
    if (args.syncPhoto && picture) patch.imageUrl = picture;
    if (args.searchable !== undefined) patch.searchable = args.searchable;
    if (args.profileVisibility !== undefined) patch.profileVisibility = args.profileVisibility;
    await ctx.db.patch(user._id, patch);
  },
});

/* ───────── public profile (works signed-out, exposes only safe fields) ───────── */

export const getPublicProfile = query({
  args: { username: v.string() },
  handler: async (ctx, { username }) => {
    const handle = normalizeUsername(username).slice(0, 40);
    const user = await ctx.db.query("users").withIndex("by_username", (q) => q.eq("username", handle)).unique();
    if (!user) return { status: "not_found" as const };

    const identity = await ctx.auth.getUserIdentity();
    const viewer = identity
      ? await ctx.db.query("users").withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject)).unique()
      : null;
    const isSelf = viewer?._id === user._id;

    if ((user.profileVisibility ?? "public") === "members" && !viewer) {
      return { status: "members_only" as const, username: user.username! };
    }
    return {
      status: "ok" as const,
      profile: {
        username: user.username!,
        name: user.name,
        bio: user.bio ?? "",
        imageUrl: user.imageUrl ?? null,
        joinedAt: user.usernameClaimedAt ?? user._creationTime,
        badges: await badgesFor(ctx, user._id),
      },
      // Never includes ids, email, presence or referral data
      viewer: viewer
        ? { isSelf, relation: isSelf ? ({ kind: "none" } as Relation) : relationOf(await relationships(ctx, viewer._id), user._id) }
        : null,
    };
  },
});

/* ───────── search by Tars ID ───────── */

export const search = query({
  args: { query: v.string() },
  handler: async (ctx, { query: text }) => {
    const { user: me } = await requireIdentityUser(ctx);
    const term = normalizeUsername(text).replace(/[^a-z0-9_]/g, "").slice(0, USERNAME_MAX);
    if (term.length < 2) return [];

    const prefix = await ctx.db
      .query("users")
      .withIndex("by_username", (q) => q.gte("username", term).lt("username", term + "\uffff"))
      .take(30);
    const exact = prefix.find((u) => u.username === term) ?? null;

    // Prefix search respects "searchable"; typing someone's full Tars ID always finds them
    const results = prefix.filter((u) => u._id !== me._id && (u.searchable !== false || u.username === term));
    results.sort((a, b) => Number(b === exact) - Number(a === exact) || a.username!.length - b.username!.length);

    const rel = await relationships(ctx, me._id);
    return results.slice(0, 10).map((u) => ({
      username: u.username!,
      name: u.name,
      bio: u.bio ?? "",
      imageUrl: u.imageUrl ?? null,
      relation: relationOf(rel, u._id),
    }));
  },
});
const USERNAME_MAX = 24;

/* ───────── add a person / start a conversation ───────── */

const REQUESTS_PER_HOUR = 20;

export const connect = mutation({
  args: { username: v.string() },
  handler: async (ctx, { username }) => {
    const { user: me } = await requireIdentityUser(ctx);
    const target = await ctx.db
      .query("users")
      .withIndex("by_username", (q) => q.eq("username", normalizeUsername(username).slice(0, 40)))
      .unique();
    if (!target) fail("NOT_FOUND", "We couldn't find that Tars ID.");
    if (target!._id === me._id) fail("INVALID", "That's you!");

    const rel = relationOf(await relationships(ctx, me._id), target!._id);
    if (rel.kind === "connected") return { status: "connected" as const, conversationId: rel.conversationId };
    if (rel.kind === "requested") return { status: "requested" as const };

    // They already asked me → adding them back simply accepts and opens the chat
    if (rel.kind === "incoming") {
      const req = await ctx.db
        .query("chatRequests")
        .withIndex("by_sender_receiver", (q) => q.eq("senderId", target!._id).eq("receiverId", me._id))
        .first();
      if (req && req.status === "pending" && req.expiresAt > Date.now()) {
        await ctx.db.patch(req._id, { status: "accepted" });
        const conversationId = await ctx.db.insert("conversations", {
          type: "direct",
          memberIds: [req.senderId, req.receiverId],
          lastMessageTime: Date.now(),
        });
        return { status: "connected" as const, conversationId };
      }
    }

    // Flood control on outgoing requests
    const recent = await ctx.db.query("chatRequests").withIndex("by_sender", (q) => q.eq("senderId", me._id)).order("desc").take(REQUESTS_PER_HOUR);
    if (recent.length >= REQUESTS_PER_HOUR && Date.now() - recent[REQUESTS_PER_HOUR - 1]._creationTime < 60 * 60 * 1000) {
      fail("RATE_LIMITED", "You've sent a lot of requests recently. Please try again later.");
    }

    await ctx.db.insert("chatRequests", {
      senderId: me._id,
      receiverId: target!._id,
      status: "pending",
      expiresAt: Date.now() + TWENTY_FOUR_HOURS,
    });
    return { status: "requested" as const };
  },
});
