import type { Ctx } from "./community";
import { fail } from "./community";
import type { Doc } from "../_generated/dataModel";

// Shared by the Convex backend AND the Next.js UI

export const USERNAME_RULES = { min: 3, max: 20 } as const;
export const BIO_MAX = 160;
export const DISPLAY_NAME = { min: 1, max: 50 } as const;

/** Names nobody may claim: routes, official-sounding words, and common impersonation targets */
export const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "root", "system", "sysadmin", "superuser", "owner", "staff", "team", "mod", "moderator",
  "support", "help", "helpdesk", "contact", "info", "security", "abuse", "legal", "privacy", "terms", "billing",
  "tars", "tarschat", "tarsid", "official", "verified", "bot", "bots", "service", "news", "press", "careers",
  "api", "app", "www", "web", "mail", "email", "ftp", "cdn", "static", "assets", "status", "docs", "blog",
  "join", "invite", "invites", "ref", "referral", "referrals", "u", "me", "you", "user", "users", "profile", "profiles",
  "settings", "account", "accounts", "login", "logout", "signin", "signup", "sign_in", "sign_up", "register",
  "discover", "explore", "search", "communities", "community", "chat", "chats", "messages", "inbox", "home",
  "about", "null", "undefined", "none", "true", "false", "anonymous", "everyone", "all", "here", "channel", "test",
]);

const IMPERSONATION_PREFIXES = ["tars_", "tarschat", "admin_", "support_", "official_", "staff_", "moderator_", "mod_"];

export const normalizeUsername = (raw: string) => raw.trim().replace(/^@+/, "").toLowerCase();

/** Returns a human-readable problem, or null if the username is acceptable */
export function usernameProblem(raw: string): string | null {
  const s = normalizeUsername(raw);
  if (s.length < USERNAME_RULES.min || s.length > USERNAME_RULES.max) {
    return `Tars ID must be ${USERNAME_RULES.min}–${USERNAME_RULES.max} characters.`;
  }
  if (!/^[a-z0-9_]+$/.test(s)) return "Use only lowercase letters, numbers and underscores.";
  if (!/^[a-z]/.test(s)) return "Tars ID must start with a letter.";
  if (s.includes("__")) return "Avoid double underscores.";
  if (s.endsWith("_")) return "Tars ID can't end with an underscore.";
  if (RESERVED_USERNAMES.has(s) || IMPERSONATION_PREFIXES.some((p) => s.startsWith(p))) {
    return "That Tars ID is reserved.";
  }
  return null;
}

export function cleanUsername(raw: string) {
  const problem = usernameProblem(raw);
  if (problem) fail("INVALID", problem);
  return normalizeUsername(raw);
}

/* ───────── Identity helpers (token-derived, never client-supplied) ───────── */

export async function requireIdentityUser(ctx: Ctx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) fail("UNAUTHENTICATED", "Please sign in to continue.");
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity!.subject))
    .unique();
  if (!user) fail("UNAUTHENTICATED", "Your account is still being set up. Try again in a moment.");
  return { user: user as Doc<"users">, identity: identity! };
}

/**
 * Whether the sign-in provider vouches for the email address. Depending on how the token is configured, Convex exposes
 * the claim as `emailVerified` or under its raw name `email_verified` — accept both (and "true" strings).
 */
export function isEmailVerified(identity: object): boolean {
  const i = identity as Record<string, unknown>;
  const v = i.emailVerified ?? i.email_verified;
  return v === true || v === "true";
}

/** Profile photo URL from the verified token (`pictureUrl` or the raw `picture` claim) */
export function tokenPictureUrl(identity: object): string | undefined {
  const i = identity as Record<string, unknown>;
  const v = i.pictureUrl ?? i.picture;
  return typeof v === "string" && /^https:\/\//.test(v) ? v : undefined;
}

/** Collapse aliases so a+b@gmail.com and a.b@gmail.com can't pose as different people */
export function normalizeEmail(email: string) {
  const [localRaw, domainRaw] = email.trim().toLowerCase().split("@");
  if (!localRaw || !domainRaw) return email.trim().toLowerCase();
  let local = localRaw.split("+")[0];
  let domain = domainRaw;
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

/** One-way key used for duplicate detection (we never store the raw device id) */
export async function hashKey(value: string) {
  const data = new TextEncoder().encode(`${process.env.IDENTITY_KEY_PEPPER ?? ""}|${value}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const publicBasics = (u: Doc<"users">) => ({
  username: u.username ?? null,
  name: u.name,
  imageUrl: u.imageUrl ?? null,
});

/* ───────── Duplicate-account signals (hashed; used only by referral protection) ───────── */

import type { MutationCtx } from "../_generated/server";

export const validDeviceId = (d?: string) => !!d && /^[A-Za-z0-9-]{16,64}$/.test(d);

export async function registerIdentityKeys(
  ctx: MutationCtx,
  userId: Doc<"users">["_id"],
  identity: { email?: string | undefined },
  deviceId?: string
) {
  const keys: { kind: "email" | "device"; key: string }[] = [];
  if (identity.email) keys.push({ kind: "email", key: await hashKey(normalizeEmail(identity.email)) });
  if (validDeviceId(deviceId)) keys.push({ kind: "device", key: await hashKey(deviceId!) });
  for (const k of keys) {
    const existing = await ctx.db
      .query("identityKeys")
      .withIndex("by_key", (q) => q.eq("kind", k.kind).eq("key", k.key))
      .collect();
    if (!existing.some((e) => e.userId === userId)) await ctx.db.insert("identityKeys", { userId, ...k });
  }
  return keys;
}
