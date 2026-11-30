import type { Ctx } from "./community";
import type { Id } from "../_generated/dataModel";

/** Extra community-ownership slots earned through referral milestones */
export async function extraOwnedCommunities(ctx: Ctx, userId: Id<"users">) {
  const rewards = await ctx.db.query("referralRewards").withIndex("by_user", (q) => q.eq("userId", userId)).take(50);
  return rewards.reduce((sum, r) => sum + (r.reward.kind === "extra_communities" ? r.reward.amount : 0), 0);
}
