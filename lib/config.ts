// The app runs in two modes:
// - Live: real Clerk + Convex env vars set -> Clerk auth, Convex data.
// - Demo: no keys -> seeded local data + role switcher, so reviewers can
//   click through every flow without provisioning anything.
export const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
export const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL ?? "";
export const isClerkConfigured = clerkKey.startsWith("pk_") && !clerkKey.includes("REPLACE");
export const isConvexConfigured = convexUrl.startsWith("https://") && !convexUrl.includes("REPLACE");
export const isLive = isClerkConfigured && isConvexConfigured;
export const CATEGORIES = ["power tools", "garden", "kitchen", "camping", "cleaning", "other"];
