import { clerkMiddleware } from "@clerk/nextjs/server";
// Only active when Clerk keys exist; demo mode passes through.
export default process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_") &&
  !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY.includes("REPLACE")
  ? clerkMiddleware()
  : () => undefined;
export const config = { matcher: ["/((?!_next|.*\\..*).*)"] };
