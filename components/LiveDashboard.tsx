"use client";
import { useEffect, useState } from "react";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { CATEGORIES } from "@/lib/config";
import { ago } from "@/lib/demo";
import Link from "next/link";

// Live mode: Clerk identity + Convex data. Every rule below is ALSO enforced
// in convex/*.ts — hiding a button here is UX, not security.
export default function LiveDashboard() {
  const { user, isLoaded } = useUser();
  const ensureMe = useMutation(api.users.ensureMe);
  const me = useQuery(api.users.me);
  const [tab, setTab] = useState("browse");
  const [cat, setCat] = useState("");
  const tools = useQuery(api.tools.listAll, cat ? { category: cat } : {});
  const mine = useQuery(api.tools.myListings);
  const myReq = useQuery(api.loans.myRequests);
  const incoming = useQuery(api.loans.incomingRequests);
  const allLoans = useQuery(api.loans.allLoans, me?.role === "admin" ? {} : "skip");
  const createTool = useMutation(api.tools.create);
  const removeTool = useMutation(api.tools.remove);
  const request = useMutation(api.loans.request);
  const decide = useMutation(api.loans.decide);
  const markReturned = useMutation(api.loans.markReturned);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const [form, setForm] = useState({ name: "", category: "power tools", condition: "", description: "" });
  const [dates, setDates] = useState<Record<string, { s: string; e: string }>>({});

  useEffect(() => { if (user) ensureMe({ name: user.fullName ?? user.username ?? "Neighbour" }); }, [user, ensureMe]);

  if (!isLoaded) return <main className="wrap"><p>Loading…</p></main>;
  if (!user)
    return (
      <main className="wrap">
        <h1>LendLoop</h1><p className="tag">Sign in to lend or borrow.</p>
        <SignInButton mode="modal"><button>Sign in</button></SignInButton>
      </main>
    );

  const LoanCard = ({ l, actions }: any) => (
    <div className="card">
      <strong>{l.toolName}</strong> <span className="badge">{l.status}</span>
      <p className="muted">{l.borrowerName} borrowing from {l.lenderName} · {l.startDate} → {l.endDate}</p>
      {l.lastReminderAt && <p className="muted">🔔 {ago(l.lastReminderAt)} (automation)</p>}
      <div className="row">{actions}</div>
    </div>
  );

  return (
    <main className="wrap">
      <header>
        <div><h1>LendLoop dashboard</h1><p className="muted">{me?.name} · role: {me?.role}</p></div>
        <div className="row"><Link className="btn ghost" href="/">Public page</Link><UserButton /></div>
      </header>
      <nav className="tabs">
        {[["browse", "All tools"], ["mine", "My listings"], ["requests", "My requests"], ["incoming", "Incoming requests"],
          ...(me?.role === "admin" ? [["admin", "Admin: all loans"]] : [])]
          .map(([k, label]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}</button>)}
      </nav>

      {tab === "browse" && (
        <>
          <label>Filter by category
            <select value={cat} onChange={(e) => setCat(e.target.value)} style={{ maxWidth: 260 }}>
              <option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <div className="grid">
            {(tools ?? []).map((t: any) => (
              <div className="card" key={t._id}>
                <strong>{t.name}</strong>{" "}
                <span className={`badge ${t.available ? "" : "busy"}`}>{t.available ? "Available" : "On loan"}</span>{" "}
                {t.ownerTrusted && <span className="badge trusted">Trusted Lender</span>}
                <p className="muted">{t.category} · {t.condition} · owner {t.ownerName}</p>
                <p>{t.description}</p>
                {me && t.ownerId !== me._id && t.available && (
                  <>
                    <label>From<input type="date" onChange={(e) => setDates({ ...dates, [t._id]: { ...dates[t._id], s: e.target.value } })} /></label>
                    <label>To<input type="date" onChange={(e) => setDates({ ...dates, [t._id]: { ...dates[t._id], e: e.target.value } })} /></label>
                    <button onClick={() => request({ toolId: t._id, startDate: dates[t._id]?.s, endDate: dates[t._id]?.e })}>Request to borrow</button>
                  </>
                )}
                {me && (t.ownerId === me._id || me.role === "admin") &&
                  <button className="ghost" onClick={() => removeTool({ toolId: t._id })}>Remove listing</button>}
                {me?.role === "admin" && (
                  <button className="ghost" onClick={() => setTrusted({ userId: t.ownerId, trusted: !t.ownerTrusted })}>
                    {t.ownerTrusted ? "Remove Trusted" : "Mark owner Trusted Lender"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "mine" && (
        <>
          <div className="card" style={{ maxWidth: 520 }}>
            <h2 style={{ marginTop: 0 }}>List a tool</h2>
            <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label>Category<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label>Condition<input value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })} /></label>
            <label>Description<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
            <button onClick={async () => { await createTool(form); setForm({ name: "", category: "power tools", condition: "", description: "" }); }}>List tool</button>
          </div>
          <h2>My listings</h2>
          <div className="grid">{(mine ?? []).map((t: any) => (
            <div className="card" key={t._id}><strong>{t.name}</strong><p className="muted">{t.category} · {t.condition}</p><p>{t.description}</p></div>
          ))}</div>
        </>
      )}

      {tab === "requests" && <div className="grid">{(myReq ?? []).map((l: any) => (
        <LoanCard key={l._id} l={l} actions={["approved", "overdue"].includes(l.status) &&
          <button onClick={() => markReturned({ loanId: l._id })}>Mark returned</button>} />
      ))}</div>}

      {tab === "incoming" && <div className="grid">{(incoming ?? []).map((l: any) => (
        <LoanCard key={l._id} l={l} actions={l.status === "pending" && <>
          <button onClick={() => decide({ loanId: l._id, approve: true })}>Approve</button>
          <button className="ghost" onClick={() => decide({ loanId: l._id, approve: false })}>Decline</button>
        </>} />
      ))}</div>}

      {tab === "admin" && me?.role === "admin" && (
        <><h2>All loans (admin)</h2><div className="grid">{(allLoans ?? []).map((l: any) => <LoanCard key={l._id} l={l} />)}</div></>
      )}
    </main>
  );
}
