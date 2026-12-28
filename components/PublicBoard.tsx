"use client";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { DEMO_TOOLS } from "@/lib/demo";
import { isLive } from "@/lib/config";
import Link from "next/link";

function LiveList() {
  const tools = useQuery(api.tools.listPublic);
  if (!tools) return <p className="muted">Loading tools…</p>;
  return <List tools={tools} />;
}
function List({ tools }: { tools: { id: string; name: string; category: string }[] }) {
  return (
    <div className="grid">
      {tools.map((t) => (
        <div className="card" key={t.id}>
          <strong>{t.name}</strong>
          <p><span className="badge">{t.category}</span></p>
        </div>
      ))}
    </div>
  );
}
// Public page: read-only list, name + category only, no owner details.
export default function PublicBoard() {
  return (
    <main className="wrap">
      <header>
        <div>
          <h1>LendLoop</h1>
          <p className="tag">Borrow what you need. Lend what you don&apos;t.</p>
        </div>
        <Link className="btn" href="/dashboard">Sign in to lend or borrow</Link>
      </header>
      <h2>Available in the neighbourhood</h2>
      {isLive ? <LiveList /> : <List tools={DEMO_TOOLS} />}
      {!isLive && <p className="muted">Demo mode — add Clerk + Convex keys (see README) for live data.</p>}
    </main>
  );
}
