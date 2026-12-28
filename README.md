# LendLoop

**Borrow what you need. Lend what you don't.**

A neighbourhood tool-lending board with automated notifications and overdue
reminders. Built for the Fluence Full-Stack Developer take-home.

Stack: **Next.js (App Router) + Clerk + Convex + n8n + TypeScript**.

## Quick start (demo mode — no keys needed)

```bash
npm install
npm run dev        # http://localhost:3000
```

With no env vars set, the app runs in **demo mode**: seeded tools/loans and a
user/admin role switcher on `/dashboard`, so every flow (browse, filter,
list, request, approve/decline, return, admin view, Trusted Lender) can be
clicked through immediately. Demo data is local state only.

## Live mode (Clerk + Convex)

1. Create a Clerk app; add a JWT template named **`convex`**
   (Clerk dashboard → JWT templates → Convex preset).
2. `cp .env.example .env.local` and fill in:
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`
   - run `npx convex dev` once — it creates the deployment, writes
     `NEXT_PUBLIC_CONVEX_URL` / `CONVEX_DEPLOYMENT`, and regenerates
     `convex/_generated/` (the checked-in stubs are replaced).
3. In Convex env (`npx convex env set ...`):
   - `CLERK_JWT_ISSUER_DOMAIN` — your Clerk frontend API URL
   - `N8N_WEBHOOK_URL` — e.g. `http://localhost:5678/webhook/lendloop-request`
   - `N8N_WEBHOOK_SECRET` — long random secret, same value as in n8n
4. Promote an admin: sign in once (creates your `users` row as `user`), then
   set `role: "admin"` on that row in the Convex dashboard. Role is never
   accepted from the client.
5. `npm run dev`

## n8n workflows

```bash
# .env (gitignored): N8N_WEBHOOK_SECRET, CONVEX_SITE_URL, N8N_ENCRYPTION_KEY
docker compose up -d        # n8n on http://localhost:5678
```

Import the three files in `n8n/` (Workflows → Import from file), then:
activate both main workflows, set **Error Workflow = "LendLoop - Error
handler"** in each workflow's settings, and enable *Retry on fail* (3 tries)
on the HTTP nodes — retries are safe because write-backs are idempotent.

| Workflow | Trigger | What it does |
|---|---|---|
| `lendloop-request-notification.json` | Webhook from Convex | Verifies HMAC, mock-notifies (log), responds 200 |
| `lendloop-overdue-reminders.json` | Daily 09:00 schedule | Signed GET `/overdue` from Convex → reminder per borrower (mock log) → signed, idempotent POST `/reminder-sent` |
| `lendloop-error-handler.json` | Error trigger | Logs failures visibly; swap for Slack/email in production |

## Architecture

```
Browser ── Clerk (auth, JWT template "convex")
   │
Next.js App Router
   ├─ /            public board: name + category only (no owner data)
   └─ /dashboard   browse/filter, my listings, my requests,
                   incoming requests, admin all-loans + Trusted Lender
   │
Convex (data + backend logic + HTTP endpoints)
   ├─ schema: users / tools / loans / processedEvents (idempotency ledger)
   ├─ RBAC enforced in every function (convex/lib/auth.ts)
   ├─ on request create/approve/decline/return → scheduler → signed webhook
   └─ HTTP: GET /overdue, POST /reminder-sent (both HMAC-verified)
   │
n8n (self-hosted via docker-compose)
   ├─ request-notification webhook workflow
   └─ daily overdue-reminder workflow → idempotent write-back
```

Automation activity is stored on the loan (`lastReminderAt`,
`reminderCount`, `lastNotificationAt`) and shown in the UI
("🔔 Reminder sent 2 days ago").

## Security & data-minimization decisions

- **RBAC in Convex, not the UI.** Identity from the Clerk JWT; role from our
  own `users` table. Users can only create/edit/delete their own listings and
  act on loans they are part of; only the lender approves/declines; admins
  can remove any listing, view all loans, and mark Trusted Lenders
  (`convex/lib/auth.ts`, checks inside every mutation/query).
- **Public page leaks nothing:** `tools.listPublic` returns name + category
  only — no owner names, ids, or descriptions.
- **Minimal webhook payloads:** event, loan id, tool name, dates, user ids.
  No emails or personal details. The overdue endpoint returns only what a
  reminder needs (tool, borrower first name, due date).
- **HMAC-SHA256 both directions** over `timestamp.body`, 5-minute replay
  window, constant-time comparison (`convex/lib/hmac.ts`, mirrored in the
  n8n Code nodes). The secret lives only in Convex env + n8n env — never in
  code or in the exported workflow JSON.
- **Idempotent write-backs:** reminder key `reminder:<loanId>:<date>` is
  recorded in `processedEvents`; a retried n8n execution is acknowledged but
  never double-counts.
- **Failures are visible:** Convex retries the webhook 3× with backoff and
  logs; n8n has a dedicated error workflow. A down n8n never blocks
  borrowing (notification is scheduled, fire-and-forget).
- Input is length-capped and category/date validated server-side; owner and
  borrower ids always come from identity, never from client input.

## What I would change for production

- Real notification channel (email via Resend/SES or Slack) with per-user
  preferences and opt-out; store contact details encrypted, access-logged.
- Raw-body HMAC verification on the n8n webhook node (byte-exact) instead of
  re-serialized JSON; rotate the shared secret on a schedule.
- Rate limiting + abuse controls on borrow requests; image uploads for tools
  (Convex file storage) with content checks.
- Pagination on tool/loan lists, indexes already in place; audit log table
  for admin actions; soft-delete retention policy.
- CI: typecheck + Convex function tests + Playwright smoke test; preview
  deployments per PR; error tracking (Sentry) and uptime alerts on n8n.
- For a healthcare-adjacent product: field-level encryption for sensitive
  data, strict audit trails, data-retention/erasure flows, and a privacy
  review before adding any new data field to a payload.

## Scripts

`npm run dev` · `npm run build` · `npm run typecheck` · `npm run convex:dev`
