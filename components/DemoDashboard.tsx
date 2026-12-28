"use client";
import { useState } from "react";
import { CATEGORIES } from "@/lib/config";
import { DEMO_LOANS, DEMO_TOOLS, ago, type DemoLoan, type DemoTool } from "@/lib/demo";
import Link from "next/link";

// Demo mode mirrors the live flows locally (incl. role rules) so reviewers
// can click everything without keys. Live mode enforces the same rules in Convex.
export default function DemoDashboard() {
  const [role, setRole] = useState<"user" | "admin">("user");
  const [tab, setTab] = useState("browse");
  const [cat, setCat] = useState("");
  const [tools, setTools] = useState<DemoTool[]>(DEMO_TOOLS);
  const [loans, setLoans] = useState<DemoLoan[]>(DEMO_LOANS);
  const [trusted, setTrusted] = useState<Record<string, boolean>>({ Ayesha: true });
  const [form, setForm] = useState({ name: "", category: "power tools", condition: "", description: "" });
  const [dates, setDates] = useState<Record<string, { s: string; e: string }>>({});
  const me = "You";
  const busy = new Set(loans.filter((l) => ["approved", "overdue"].includes(l.status)).map((l) => l.toolId));
  const toolName = (id: string) => tools.find((t) => t.id === id)?.name ?? "(removed)";

  const addTool = () => {
    if (!form.name.trim()) return;
    setTools([{ id: `t${Date.now()}`, owner: me, ...form }, ...tools]);
    setForm({ name: "", category: "power tools", condition: "", description: "" });
    setTab("mine");
  };
  const request = (t: DemoTool) => {
    const d = dates[t.id]; if (!d?.s || !d?.e) return alert("Pick start and end dates");
    setLoans([{ id: `l${Date.now()}`, toolId: t.id, borrower: me, lender: t.owner, startDate: d.s, endDate: d.e, status: "pending", reminderCount: 0 }, ...loans]);
    setTab("requests");
  };
  const setStatus = (id: string, status: string) => setLoans(loans.map((l) => (l.id === id ? { ...l, status } : l)));

  const LoanCard = ({ l, actions }: { l: DemoLoan; actions?: React.ReactNode }) => (
    <div className="card" key={l.id}>
      <strong>{toolName(l.toolId)}</strong> <span className="badge">{l.status}</span>
      <p className="muted">{l.borrower} borrowing from {l.lender} · {l.startDate} → {l.endDate}</p>
      {l.lastReminderAt && <p className="muted">🔔 {ago(l.lastReminderAt)} (automation)</p>}
      <div className="row">{actions}</div>
    </div>
  );

  return (
    <main className="wrap">
      <header>
        <div><h1>LendLoop dashboard</h1><p className="muted">Demo mode — same rules as live, enforced in Convex when keys are set.</p></div>
        <div className="row">
          <label>Acting role&nbsp;
            <select value={role} onChange={(e) => setRole(e.target.value as any)} style={{ width: "auto" }}>
              <option value="user">user</option><option value="admin">admin</option>
            </select>
          </label>
          <Link className="btn ghost" href="/">Public page</Link>
        </div>
      </header>

      <nav className="tabs">
        {[["browse", "All tools"], ["mine", "My listings"], ["requests", "My requests"], ["incoming", "Incoming requests"], ...(role === "admin" ? [["admin", "Admin: all loans"]] : [])]
          .map(([k, label]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}</button>)}
      </nav>

      {tab === "browse" && (
        <>
          <label>Filter by category
            <select value={cat} onChange={(e) => setCat(e.target.value)} style={{ maxWidth: 260 }}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <div className="grid">
            {tools.filter((t) => !cat || t.category === cat).map((t) => (
              <div className="card" key={t.id}>
                <strong>{t.name}</strong>{" "}
                <span className={`badge ${busy.has(t.id) ? "busy" : ""}`}>{busy.has(t.id) ? "On loan" : "Available"}</span>{" "}
                {trusted[t.owner] && <span className="badge trusted">Trusted Lender</span>}
                <p className="muted">{t.category} · {t.condition} · owner {t.owner}</p>
                <p>{t.description}</p>
                {t.owner !== me && !busy.has(t.id) && (
                  <>
                    <label>From<input type="date" onChange={(e) => setDates({ ...dates, [t.id]: { ...dates[t.id], s: e.target.value } })} /></label>
                    <label>To<input type="date" onChange={(e) => setDates({ ...dates, [t.id]: { ...dates[t.id], e: e.target.value } })} /></label>
                    <button onClick={() => request(t)}>Request to borrow</button>
                  </>
                )}
                {(t.owner === me || role === "admin") && (
                  <button className="ghost" onClick={() => setTools(tools.filter((x) => x.id !== t.id))}>
                    {role === "admin" && t.owner !== me ? "Remove (admin)" : "Remove my listing"}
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
            <button onClick={addTool}>List tool</button>
          </div>
          <h2>My listings</h2>
          <div className="grid">{tools.filter((t) => t.owner === me).map((t) => (
            <div className="card" key={t.id}><strong>{t.name}</strong><p className="muted">{t.category} · {t.condition}</p><p>{t.description}</p></div>
          ))}</div>
        </>
      )}

      {tab === "requests" && <div className="grid">{loans.filter((l) => l.borrower === me).map((l) => (
        <LoanCard key={l.id} l={l} actions={["approved", "overdue"].includes(l.status) &&
          <button onClick={() => setStatus(l.id, "returned")}>Mark returned</button>} />
      ))}</div>}

      {tab === "incoming" && <div className="grid">{loans.filter((l) => l.lender === me).map((l) => (
        <LoanCard key={l.id} l={l} actions={l.status === "pending" && <>
          <button onClick={() => setStatus(l.id, "approved")}>Approve</button>
          <button className="ghost" onClick={() => setStatus(l.id, "declined")}>Decline</button>
        </>} />
      ))}</div>}

      {tab === "admin" && role === "admin" && (
        <>
          <h2>All loans (admin)</h2>
          <div className="grid">{loans.map((l) => <LoanCard key={l.id} l={l} />)}</div>
          <h2>Trusted Lenders (admin)</h2>
          <div className="row">{[...new Set(tools.map((t) => t.owner))].map((o) => (
            <button key={o} className="ghost" onClick={() => setTrusted({ ...trusted, [o]: !trusted[o] })}>
              {o}: {trusted[o] ? "Trusted ✓ (click to remove)" : "Mark trusted"}
            </button>
          ))}</div>
        </>
      )}
    </main>
  );
}
