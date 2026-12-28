import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin, requireUser } from "./lib/auth";

// Provision on first sign-in. Role defaults to "user" server-side;
// a client can never ask to become admin.
export const ensureMe = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");
    const existing = await ctx.db.query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", identity.subject)).unique();
    if (existing) return existing._id;
    return ctx.db.insert("users", {
      clerkId: identity.subject, name: name.slice(0, 80), role: "user", trustedLender: false,
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    try { return await requireUser(ctx); } catch { return null; }
  },
});

// Admin only: mark a lender as Trusted Lender.
export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    await ctx.db.patch(userId, { trustedLender: trusted });
  },
});
