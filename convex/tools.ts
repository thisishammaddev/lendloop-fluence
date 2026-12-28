import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin, requireUser } from "./lib/auth";
import { CATEGORIES } from "./schema";

const clean = (s: string, max: number) => s.trim().slice(0, max);

// PUBLIC: read-only, name + category only. No owner details ever leave the server.
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db.query("tools").collect();
    return tools.filter((t) => !t.removed).map((t) => ({ id: t._id, name: t.name, category: t.category }));
  },
});

// AUTHENTICATED: all tools with availability, filterable by category.
export const listAll = query({
  args: { category: v.optional(v.string()) },
  handler: async (ctx, { category }) => {
    await requireUser(ctx);
    const tools = (await ctx.db.query("tools").collect())
      .filter((t) => !t.removed && (!category || t.category === category));
    const active = (await ctx.db.query("loans").collect())
      .filter((l) => l.status === "approved" || l.status === "overdue");
    const busy = new Set(active.map((l) => l.toolId));
    return Promise.all(tools.map(async (t) => {
      const owner = await ctx.db.get(t.ownerId);
      return {
        ...t,
        available: !busy.has(t._id),
        ownerName: owner?.name ?? "Neighbour",
        ownerTrusted: owner?.trustedLender ?? false,
      };
    }));
  },
});

export const myListings = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    return (await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", me._id)).collect())
      .filter((t) => !t.removed);
  },
});

export const create = mutation({
  args: { name: v.string(), category: v.string(), condition: v.string(), description: v.string() },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    if (!(CATEGORIES as readonly string[]).includes(args.category)) throw new Error("Unknown category");
    if (!clean(args.name, 80)) throw new Error("Name required");
    return ctx.db.insert("tools", {
      ownerId: me._id, // owner from identity, never from client input
      name: clean(args.name, 80), category: args.category,
      condition: clean(args.condition, 60), description: clean(args.description, 500),
      removed: false,
    });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), name: v.string(), category: v.string(), condition: v.string(), description: v.string() },
  handler: async (ctx, { toolId, ...args }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removed) throw new Error("Tool not found");
    if (tool.ownerId !== me._id && me.role !== "admin") throw new Error("You can only edit your own listings");
    await ctx.db.patch(toolId, {
      name: clean(args.name, 80), category: args.category,
      condition: clean(args.condition, 60), description: clean(args.description, 500),
    });
  },
});

// User deletes own listing; admin can remove ANY listing.
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new Error("Tool not found");
    if (tool.ownerId !== me._id && me.role !== "admin") throw new Error("You can only remove your own listings");
    await ctx.db.patch(toolId, { removed: true });
  },
});

// Admin helper kept explicit for the admin panel (same check via requireAdmin).
export const adminRemove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    await requireAdmin(ctx);
    await ctx.db.patch(toolId, { removed: true });
  },
});
