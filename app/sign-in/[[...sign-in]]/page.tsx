import { SignIn } from "@clerk/nextjs";
import { isLive } from "@/lib/config";
import Link from "next/link";
export default function SignInPage() {
  if (!isLive)
    return (
      <main className="wrap">
        <h1>Demo sign-in</h1>
        <p className="muted">No Clerk keys configured, so the dashboard runs in demo mode with a role switcher.</p>
        <Link className="btn" href="/dashboard">Continue to dashboard</Link>
      </main>
    );
  return <main className="wrap"><SignIn /></main>;
}
