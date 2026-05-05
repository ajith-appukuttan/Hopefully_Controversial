"use client";

import dynamic from "next/dynamic";

const AdversaryDashboard = dynamic(
  () => import("@/components/AdversaryDashboard"),
  { ssr: false },
);

export default function AdversaryPage() {
  return (
    <div className="flex flex-col flex-1 bg-zinc-950 text-zinc-100 font-sans min-h-screen">
      {/* Header */}
      <header className="border-b border-zinc-800 px-6 py-3">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-bold tracking-tight text-white">
              RedZone
            </h1>
            <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded-full font-medium">
              ADVERSARY
            </span>
          </div>
          <p className="text-xs text-zinc-500">
            Compliance Training Simulator
          </p>
        </div>
      </header>

      {/* Dashboard */}
      <main className="flex-1">
        <AdversaryDashboard />
      </main>
    </div>
  );
}
