"use client";
import DemoDashboard from "@/components/DemoDashboard";
import LiveDashboard from "@/components/LiveDashboard";
import { isLive } from "@/lib/config";
export default function Dashboard() { return isLive ? <LiveDashboard /> : <DemoDashboard />; }
