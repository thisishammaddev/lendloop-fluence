import { internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { requireAdmin, requireUser } from "./lib/auth";
import { signPayload } from "./lib/hmac";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function scheduleNotify(ctx: any, loanId: string, event: string) {
  // Fire-and-forget via scheduler: a down n8n never blocks the borrow flow.
  await ctx.scheduler.runAfter(0, internal.loans.notifyN8n, { loanId, event });
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const me = await requireUser(ctx);
    if (!DATE.test(startDate) || !DATE.test(endDate) || endDate < startDate)
      throw new Error("Invalid date range");
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removed) throw new Error("Tool not found");
    if (tool.ownerId === me._id) throw new Error("You cannot borrow your own tool");
    const loanId = await ctx.db.insert("loans", {
      toolId, borrowerId: me._id, lenderId: tool.ownerId,
      startDate, endDate, status: "pending", reminderCount: 0,
    });
    await scheduleNotify(ctx, loanId, "request.created");
    return loanId;
  },
});

// Only the lender (tool owner) can approve/decline requests on their tools.
export const decide = mutation({
  args: { loanId: v.id("loans"), approve: v.boolean() },
  handler: async (ctx, { loanId, approve }) => {
    const me = await requireUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new Error("Loan not found");
    if (loan.lenderId !== me._id) throw new Error("Only the lender can decide this request");
    if (loan.status !== "pending") throw new Error("Request already decided");
    await ctx.db.patch(loanId, { status: approve ? "approved" : "declined" });
    await scheduleNotify(ctx, loanId, approve ? "request.approved" : "request.declined");
  },
});

// Lender or borrower can mark returned; nobody else.
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new Error("Loan not found");
    if (loan.lenderId !== me._id && loan.borrowerId !== me._id && me.role !== "admin")
      throw new Error("Only the lender or borrower can mark this returned");
    if (loan.status !== "approved" && loan.status !== "overdue") throw new Error("Loan is not active");
    await ctx.db.patch(loanId, { status: "returned" });
    await scheduleNotify(ctx, loanId, "loan.returned");
  },
});

async function enrich(ctx: any, loans: any[]) {
  return Promise.all(loans.map(async (l) => {
    const [tool, borrower, lender] = await Promise.all([
      ctx.db.get(l.toolId), ctx.db.get(l.borrowerId), ctx.db.get(l.lenderId),
    ]);
    return {
      ...l, toolName: tool?.name ?? "(removed)", category: tool?.category ?? "",
      borrowerName: borrower?.name ?? "Neighbour", lenderName: lender?.name ?? "Neighbour",
      lenderTrusted: lender?.trustedLender ?? false,
    };
  }));
}

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    return enrich(ctx, await ctx.db.query("loans").withIndex("by_borrower", (q: any) => q.eq("borrowerId", me._id)).collect());
  },
});

export const incomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    return enrich(ctx, await ctx.db.query("loans").withIndex("by_lender", (q: any) => q.eq("lenderId", me._id)).collect());
  },
});

// Admin only: view ALL loans.
export const allLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return enrich(ctx, await ctx.db.query("loans").collect());
  },
});

// ---- n8n integration (internal) ----

// Minimal payload: ids + event + tool name only. No emails, no owner details.
export const loanForNotify = internalQuery({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    const tool = await ctx.db.get(loan.toolId);
    return {
      loanId, toolName: tool?.name ?? "(removed)", status: loan.status,
      startDate: loan.startDate, endDate: loan.endDate,
      borrowerId: loan.borrowerId, lenderId: loan.lenderId,
    };
  },
});

export const markNotified = internalMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => ctx.db.patch(loanId, { lastNotificationAt: Date.now() }),
});

// Convex -> n8n webhook, HMAC-signed. Retries with backoff; failures are
// logged (visible in Convex logs + n8n error workflow), never silent.
export const notifyN8n = internalAction({
  args: { loanId: v.id("loans"), event: v.string() },
  handler: async (ctx, { loanId, event }) => {
    const url = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!url || !secret) { console.warn("n8n not configured; skipping notification", event); return; }
    const loan = await ctx.runQuery(internal.loans.loanForNotify, { loanId });
    if (!loan) return;
    const body = JSON.stringify({ event, ...loan, idempotencyKey: `${event}:${loanId}` });
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const ts = String(Date.now());
        const signature = await signPayload(secret, ts, body);
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-lendloop-timestamp": ts, "x-lendloop-signature": signature },
          body,
        });
        if (res.ok) { await ctx.runMutation(internal.loans.markNotified, { loanId }); return; }
        console.error(`n8n webhook ${event} attempt ${attempt + 1}: HTTP ${res.status}`);
      } catch (e) {
        console.error(`n8n webhook ${event} attempt ${attempt + 1} failed`, e);
      }
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
    console.error(`n8n webhook ${event} for loan ${loanId} failed after 3 attempts`);
  },
});

// Overdue loans for the daily n8n workflow (called via signed HTTP endpoint).
export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = new Date().toISOString().slice(0, 10);
    const loans = (await ctx.db.query("loans").collect())
      .filter((l) => (l.status === "approved" || l.status === "overdue") && l.endDate < today);
    return enrich(ctx, loans);
  },
});

// Idempotent write-back from n8n: same idempotencyKey never double-counts.
export const recordReminder = internalMutation({
  args: { loanId: v.id("loans"), idempotencyKey: v.string() },
  handler: async (ctx, { loanId, idempotencyKey }) => {
    const seen = await ctx.db.query("processedEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey)).unique();
    if (seen) return { duplicate: true };
    await ctx.db.insert("processedEvents", { idempotencyKey, kind: "reminder", createdAt: Date.now() });
    const loan = await ctx.db.get(loanId);
    if (!loan) return { duplicate: false, missing: true };
    await ctx.db.patch(loanId, {
      status: loan.status === "approved" ? "overdue" : loan.status,
      lastReminderAt: Date.now(), reminderCount: loan.reminderCount + 1,
    });
    return { duplicate: false };
  },
});
