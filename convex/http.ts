import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { verifyPayload } from "./lib/hmac";

const http = httpRouter();

// n8n -> Convex, both directions HMAC-signed with the shared secret.
// GET  /overdue          daily workflow fetches overdue loans (minimal fields)
// POST /reminder-sent    idempotent write-back after a reminder is sent
async function authorized(req: Request, body: string) {
  const secret = process.env.N8N_WEBHOOK_SECRET;
  if (!secret) return false;
  const ts = req.headers.get("x-lendloop-timestamp") ?? "";
  const sig = req.headers.get("x-lendloop-signature") ?? "";
  return verifyPayload(secret, ts, body, sig);
}
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

http.route({
  path: "/overdue", method: "GET",
  handler: httpAction(async (ctx, req) => {
    if (!(await authorized(req, ""))) return json({ error: "bad signature" }, 401);
    const loans = await ctx.runQuery(internal.loans.overdueLoans, {});
    // Data minimization: only what the reminder needs.
    return json(loans.map((l: any) => ({
      loanId: l._id, toolName: l.toolName, borrowerName: l.borrowerName,
      endDate: l.endDate, reminderCount: l.reminderCount,
    })));
  }),
});

http.route({
  path: "/reminder-sent", method: "POST",
  handler: httpAction(async (ctx, req) => {
    const body = await req.text();
    if (!(await authorized(req, body))) return json({ error: "bad signature" }, 401);
    const { loanId, idempotencyKey } = JSON.parse(body);
    if (!loanId || !idempotencyKey) return json({ error: "loanId + idempotencyKey required" }, 400);
    const result = await ctx.runMutation(internal.loans.recordReminder, { loanId, idempotencyKey });
    return json({ ok: true, ...result });
  }),
});

export default http;
