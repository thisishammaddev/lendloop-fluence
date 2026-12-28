import "./globals.css";
import Providers from "@/components/Providers";
import type { ReactNode } from "react";
export const metadata = { title: "LendLoop — Borrow what you need. Lend what you don't.", description: "Neighbourhood tool-lending board with automated reminders." };
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><Providers>{children}</Providers></body></html>;
}
