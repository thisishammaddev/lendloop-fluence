import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const CATEGORIES = ["power tools", "garden", "kitchen", "camping", "cleaning", "other"] as const;

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    name: v.string(),
    // Role is stored server-side only. It is NEVER taken from client input.
    // Promote an admin in the Convex dashboard / via a trusted seed mutation.
    role: v.union(v.literal("admin"), v.literal("user")),
    trustedLender: v.boolean(),
  }).index("by_clerk", ["clerkId"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
    removed: v.boolean(),
  }).index("by_owner", ["ownerId"]),

  loans: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    lenderId: v.id("users"),
    startDate: v.string(), // ISO date yyyy-mm-dd
    endDate: v.string(),
    status: v.union(
      v.literal("pending"), v.literal("approved"), v.literal("declined"),
      v.literal("returned"), v.literal("overdue"),
    ),
    // Bonus: automation activity shown on the loan, e.g. "Reminder sent 2 days ago".
    lastReminderAt: v.optional(v.number()),
    reminderCount: v.number(),
    lastNotificationAt: v.optional(v.number()),
  }).index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_status", ["status"]),

  // Idempotency ledger for n8n write-backs: a retried webhook with the same
  // key is acknowledged but never applied twice.
  processedEvents: defineTable({
    idempotencyKey: v.string(),
    kind: v.string(),
    createdAt: v.number(),
  }).index("by_key", ["idempotencyKey"]),
});
