"use client";

import dynamic from "next/dynamic";

const ExpertCallScreen = dynamic(
  () => import("@/components/ExpertCallScreen"),
  { ssr: false },
);

export default function ExpertPage() {
  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-950 text-zinc-100 font-sans min-h-screen">
      <ExpertCallScreen />
    </div>
  );
}
