// Seeded demo data (demo mode only — live mode reads from Convex).
export type DemoTool = { id: string; owner: string; name: string; category: string; condition: string; description: string; trusted?: boolean };
export type DemoLoan = { id: string; toolId: string; borrower: string; lender: string; startDate: string; endDate: string; status: string; lastReminderAt?: number; reminderCount: number };
export const DEMO_TOOLS: DemoTool[] = [
  { id: "t1", owner: "Ayesha", name: "Cordless drill", category: "power tools", condition: "Good", description: "18V drill/driver with two batteries and bit set.", trusted: true },
  { id: "t2", owner: "Marco", name: "Extension ladder 6m", category: "other", condition: "Used, sturdy", description: "Aluminium extension ladder, reaches second floor." },
  { id: "t3", owner: "Ayesha", name: "Hedge trimmer", category: "garden", condition: "Like new", description: "Cordless hedge trimmer, 50cm blade." },
  { id: "t4", owner: "Priya", name: "Stand mixer", category: "kitchen", condition: "Good", description: "5L stand mixer with dough hook." },
  { id: "t5", owner: "Tom", name: "4-person tent", category: "camping", condition: "Good", description: "Waterproof tent, footprint included." },
  { id: "t6", owner: "You", name: "Pressure washer", category: "cleaning", condition: "Good", description: "140 bar, patio attachment included." },
];
const d = (offset: number) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
export const DEMO_LOANS: DemoLoan[] = [
  { id: "l1", toolId: "t1", borrower: "You", lender: "Ayesha", startDate: d(-1), endDate: d(2), status: "approved", reminderCount: 0 },
  { id: "l2", toolId: "t6", borrower: "Marco", lender: "You", startDate: d(1), endDate: d(3), status: "pending", reminderCount: 0 },
  { id: "l3", toolId: "t5", borrower: "You", lender: "Tom", startDate: d(-6), endDate: d(-2), status: "overdue", reminderCount: 1, lastReminderAt: Date.now() - 2 * 864e5 },
];
export const ago = (ts?: number) => {
  if (!ts) return "";
  const days = Math.floor((Date.now() - ts) / 864e5);
  return days <= 0 ? "Reminder sent today" : `Reminder sent ${days} day${days === 1 ? "" : "s"} ago`;
};
