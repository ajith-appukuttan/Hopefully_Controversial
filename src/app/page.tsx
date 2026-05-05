import Link from "next/link";

export default function Home() {
  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-950 text-zinc-100 font-sans min-h-screen">
      <div className="max-w-xl mx-auto p-8 text-center space-y-8">
        {/* Logo */}
        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tight text-white">
            RedZone
          </h1>
          <p className="text-zinc-400 text-sm">
            Adversarial AI Compliance Training Simulator
          </p>
        </div>

        {/* Description */}
        <p className="text-zinc-500 text-sm leading-relaxed max-w-md mx-auto">
          Practice handling tricky customer scenarios before they happen for
          real. AI-powered adversarial training catches compliance violations
          safely — turning first offenses into coaching moments instead of
          terminations.
        </p>

        {/* Role selection */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Link
            href="/adversary"
            className="rounded-xl border-2 border-red-800 bg-red-950/30 p-6 hover:bg-red-950/50 transition-colors group"
          >
            <h2 className="text-lg font-semibold text-red-400 group-hover:text-red-300">
              Adversary / Manager
            </h2>
            <p className="text-xs text-zinc-500 mt-2">
              Select scenarios, coach the AI customer, view live detections, and
              generate coaching summaries.
            </p>
          </Link>

          <div className="rounded-xl border-2 border-zinc-800 bg-zinc-900/30 p-6 opacity-60">
            <h2 className="text-lg font-semibold text-zinc-400">
              Expert (Agent)
            </h2>
            <p className="text-xs text-zinc-500 mt-2">
              Experts join via a session link from the adversary dashboard. They
              see only a normal incoming customer call.
            </p>
          </div>
        </div>

        {/* How it works */}
        <div className="text-left bg-zinc-900 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-300">How It Works</h3>
          <ol className="text-xs text-zinc-500 space-y-2 list-decimal list-inside">
            <li>
              The <span className="text-red-400">adversary</span> selects a red
              flag scenario and creates a session
            </li>
            <li>
              The <span className="text-indigo-400">expert</span> receives the
              session link and answers the &ldquo;customer call&rdquo;
            </li>
            <li>
              A live WebRTC audio call connects both browsers — the adversary
              plays the customer
            </li>
            <li>
              AI analyzes the expert&apos;s responses in real time and flags
              compliance violations
            </li>
            <li>
              After the call, a coaching summary provides specific, constructive
              feedback
            </li>
          </ol>
        </div>
      </div>

      <footer className="text-center py-6 text-xs text-zinc-600">
        Powered by Claude &middot; WebRTC &middot; Adversarial Training
      </footer>
    </div>
  );
}
