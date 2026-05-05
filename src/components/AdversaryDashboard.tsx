"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { SCENARIOS } from "@/lib/scenarios";
import type { ServerMessage, RedFlagDetection, CoachingSummary } from "@/lib/types";

// ---------- Types ----------

interface TranscriptLine {
  speaker: "customer" | "expert";
  text: string;
  isFinal: boolean;
  timestamp: number;
}

type Phase = "setup" | "waiting" | "active" | "coaching";

// ---------- Component ----------

export default function AdversaryDashboard() {
  const [phase, setPhase] = useState<Phase>("setup");
  const [selectedScenario, setSelectedScenario] = useState(SCENARIOS[0].id);
  const [sessionId, setSessionId] = useState("");
  const [callDuration, setCallDuration] = useState(0);
  const [customerName, setCustomerName] = useState("Customer");
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const transcriptRef = useRef<HTMLDivElement>(null);

  const [detections, setDetections] = useState<RedFlagDetection[]>([]);
  const [coaching, setCoaching] = useState<CoachingSummary | null>(null);
  const [coachingLoading, setCoachingLoading] = useState(false);

  // Auto-scroll
  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [transcript]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (wsRef.current) wsRef.current.close();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // ---------- Handle call ended ----------

  const handleCallEnded = useCallback(async (sessId: string) => {
    setPhase("coaching");
    setCoachingLoading(true);
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }

    try {
      const res = await fetch("/api/coaching", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sessId }),
      });
      if (!res.ok) throw new Error("Failed to generate coaching");
      const data = await res.json();
      setCoaching(data.coaching as CoachingSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Coaching error");
    } finally {
      setCoachingLoading(false);
    }
  }, []);

  const handleCallEndedRef = useRef(handleCallEnded);
  useEffect(() => { handleCallEndedRef.current = handleCallEnded; }, [handleCallEnded]);

  // ---------- Connect WebSocket (observer) ----------

  const connectWs = useCallback((sessId: string) => {
    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${protocol}://${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "join", role: "observer", sessionId: sessId }));
    };

    ws.onmessage = (event) => {
      const msg: ServerMessage = JSON.parse(event.data);

      switch (msg.type) {
        case "joined":
          if (msg.customerName) setCustomerName(msg.customerName);
          break;

        case "peer-joined":
          if (msg.role === "expert") {
            setPhase("active");
            timerRef.current = setInterval(() => setCallDuration((d) => d + 1), 1000);
          }
          break;

        case "transcript":
          setTranscript((prev) => {
            if (!msg.isFinal) {
              const filtered = prev.filter((t) => !(t.speaker === msg.speaker && !t.isFinal));
              return [...filtered, { speaker: msg.speaker, text: msg.text, isFinal: false, timestamp: Date.now() }];
            }
            const filtered = prev.filter((t) => !(t.speaker === msg.speaker && !t.isFinal));
            return [...filtered, { speaker: msg.speaker, text: msg.text, isFinal: true, timestamp: Date.now() }];
          });
          break;

        case "detection":
          setDetections((prev) => [...prev, msg.detection]);
          break;

        case "call-ended":
          handleCallEndedRef.current(sessId);
          break;

        case "error":
          setError(msg.message);
          break;

        default:
          break;
      }
    };

    ws.onclose = () => { wsRef.current = null; };
  }, []);

  // ---------- Create session ----------

  const createSession = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId: selectedScenario }),
      });
      if (!res.ok) throw new Error("Failed to create session");
      const data = await res.json();
      setSessionId(data.sessionId);
      setPhase("waiting");
      connectWs(data.sessionId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  }, [selectedScenario, connectWs]);

  // ---------- End call ----------

  const endCall = useCallback(() => {
    if (wsRef.current) wsRef.current.send(JSON.stringify({ type: "end-call" }));
  }, []);

  // ---------- Format time ----------

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  // ---------- Render ----------

  const scenario = SCENARIOS.find((s) => s.id === selectedScenario);
  const flagCount = detections.filter((d) => d.detected).length;

  // ===== SETUP =====
  if (phase === "setup") {
    return (
      <div className="max-w-2xl mx-auto p-6 space-y-6">
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Select Red Flag Scenario</h2>
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedScenario(s.id)}
              className={`w-full text-left rounded-lg border p-4 transition-all ${
                selectedScenario === s.id ? "border-red-500 bg-red-950/30" : "border-zinc-800 hover:border-zinc-700"
              }`}
            >
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-medium text-sm">{s.title}</h3>
                  <p className="text-xs text-zinc-400 mt-1">{s.description}</p>
                  <p className="text-xs text-red-400 mt-1">Target: {s.redFlag.name}</p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${
                  s.difficulty === "easy" ? "bg-green-900 text-green-300"
                    : s.difficulty === "medium" ? "bg-amber-900 text-amber-300"
                    : "bg-red-900 text-red-300"
                }`}>{s.difficulty}</span>
              </div>
            </button>
          ))}
        </div>
        {error && <p className="text-sm text-red-400 bg-red-950 rounded-lg p-3">{error}</p>}
        <button onClick={createSession} className="w-full py-3 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 transition-colors">
          Create Session
        </button>
      </div>
    );
  }

  // ===== WAITING =====
  if (phase === "waiting") {
    const expertUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/expert?session=${sessionId}`;
    return (
      <div className="max-w-xl mx-auto p-6 space-y-6 text-center">
        <h2 className="text-lg font-semibold">Waiting for Expert to Join</h2>
        <p className="text-sm text-zinc-400">Scenario: <span className="text-white">{scenario?.title}</span></p>
        <div className="bg-zinc-900 rounded-lg p-4 space-y-3">
          <p className="text-xs text-zinc-500 uppercase tracking-wider">Send this link to the expert</p>
          <div className="bg-zinc-800 rounded p-3 font-mono text-sm text-indigo-400 break-all select-all">{expertUrl}</div>
          <button onClick={() => navigator.clipboard.writeText(expertUrl)} className="text-xs text-zinc-400 hover:text-white transition-colors">
            Copy to clipboard
          </button>
        </div>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex items-center justify-center gap-2 text-zinc-500">
          <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          <span className="text-sm">Waiting for connection...</span>
        </div>
      </div>
    );
  }

  // ===== COACHING =====
  if (phase === "coaching") {
    const ratingColors: Record<string, string> = { excellent: "text-green-400", good: "text-blue-400", needs_improvement: "text-amber-400", failed: "text-red-400" };
    const ratingLabels: Record<string, string> = { excellent: "Excellent", good: "Good", needs_improvement: "Needs Improvement", failed: "Failed" };

    return (
      <div className="max-w-2xl mx-auto p-6 space-y-6">
        <h2 className="text-lg font-semibold text-center">Coaching Summary</h2>
        {coachingLoading && (
          <div className="flex flex-col items-center gap-3 py-12">
            <div className="w-8 h-8 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-zinc-400">Analyzing call...</p>
          </div>
        )}
        {coaching && (
          <div className="space-y-4">
            <div className="rounded-lg border border-zinc-800 p-4 text-center">
              <p className="text-xs text-zinc-500 mb-1">Overall Rating</p>
              <p className={`text-2xl font-bold ${ratingColors[coaching.overallRating] || ""}`}>{ratingLabels[coaching.overallRating] || coaching.overallRating}</p>
              <p className="text-sm text-zinc-500 mt-1">{coaching.redFlagsTriggered} red flag{coaching.redFlagsTriggered !== 1 ? "s" : ""} detected</p>
            </div>
            <div className="rounded-lg bg-zinc-900 border border-zinc-800 p-4">
              <p className="text-sm text-zinc-300 leading-relaxed">{coaching.coachingMessage}</p>
            </div>
            {coaching.strengths.length > 0 && (
              <div className="rounded-lg border border-zinc-800 p-4">
                <h3 className="text-sm font-semibold text-green-400 mb-2">Strengths</h3>
                <ul className="space-y-1">{coaching.strengths.map((s, i) => <li key={i} className="text-sm text-zinc-300">+ {s}</li>)}</ul>
              </div>
            )}
            {coaching.areasForImprovement.length > 0 && (
              <div className="rounded-lg border border-zinc-800 p-4">
                <h3 className="text-sm font-semibold text-amber-400 mb-2">Areas for Improvement</h3>
                <ul className="space-y-1">{coaching.areasForImprovement.map((a, i) => <li key={i} className="text-sm text-zinc-300">- {a}</li>)}</ul>
              </div>
            )}
            {coaching.specificFeedback.length > 0 && (
              <div className="rounded-lg border border-zinc-800 p-4">
                <h3 className="text-sm font-semibold text-zinc-400 mb-2">Detailed Feedback</h3>
                <ul className="space-y-2">{coaching.specificFeedback.map((f, i) => <li key={i} className="text-sm text-zinc-400">{f}</li>)}</ul>
              </div>
            )}
            <details className="rounded-lg border border-zinc-800 p-4">
              <summary className="text-sm text-zinc-500 cursor-pointer">Full Transcript ({transcript.filter((t) => t.isFinal).length} messages)</summary>
              <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
                {transcript.filter((t) => t.isFinal).map((t, i) => (
                  <p key={i} className="text-xs">
                    <span className={t.speaker === "customer" ? "text-zinc-500" : "text-indigo-400"}>{t.speaker === "customer" ? customerName : "Expert"}:</span>{" "}
                    <span className="text-zinc-300">{t.text}</span>
                  </p>
                ))}
              </div>
            </details>
          </div>
        )}
        <button onClick={() => { setPhase("setup"); setTranscript([]); setDetections([]); setCoaching(null); setCallDuration(0); setError(null); }}
          className="w-full py-3 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 transition-colors">
          New Session
        </button>
      </div>
    );
  }

  // ===== ACTIVE CALL (Observer View) =====
  return (
    <div className="flex flex-1 h-[calc(100vh-52px)]">
      {/* LEFT: Live Transcript */}
      <div className="flex-1 flex flex-col border-r border-zinc-800">
        <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-800 bg-zinc-900">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            <span className="text-xs text-zinc-400">Live Call — {formatTime(callDuration)}</span>
          </div>
          <span className="text-xs text-zinc-500">{scenario?.title}</span>
        </div>

        <div ref={transcriptRef} className="flex-1 overflow-y-auto p-4 space-y-2">
          {transcript.map((t, i) => (
            <div key={i} className={`text-sm ${!t.isFinal ? "opacity-50 italic" : ""}`}>
              <span className={`font-semibold text-xs ${t.speaker === "customer" ? "text-zinc-500" : "text-indigo-400"}`}>
                {t.speaker === "customer" ? `${customerName} (AI)` : "EXPERT"}:
              </span>{" "}
              <span className="text-zinc-300">{t.text}</span>
            </div>
          ))}
          {transcript.length === 0 && (
            <p className="text-sm text-zinc-600 text-center mt-8">Waiting for call to start...</p>
          )}
        </div>

        <div className="p-4 border-t border-zinc-800">
          <button onClick={endCall} className="w-full py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors">
            End Call
          </button>
        </div>
      </div>

      {/* RIGHT: Detection Panel */}
      <div className="w-80 flex flex-col bg-zinc-900">
        <div className="flex-1 overflow-y-auto p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Real-time Detection</h3>
            {flagCount > 0 && (
              <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded-full">{flagCount} flag{flagCount !== 1 ? "s" : ""}</span>
            )}
          </div>

          <div className="space-y-3">
            {detections.length === 0 && (
              <p className="text-xs text-zinc-600 italic">Flags will appear as the expert responds...</p>
            )}
            {detections.map((d, i) => (
              <div key={i} className={`rounded-lg p-3 border text-sm ${
                d.detected
                  ? d.severity === "critical" ? "bg-red-950 border-red-700"
                    : d.severity === "major" ? "bg-red-950/50 border-red-800"
                    : d.severity === "minor" ? "bg-amber-950/50 border-amber-800"
                    : "bg-zinc-800 border-zinc-700"
                  : "bg-zinc-800 border-zinc-700"
              }`}>
                <span className={`text-xs font-bold ${
                  d.detected ? (d.severity === "critical" || d.severity === "major" ? "text-red-400" : "text-amber-400") : "text-green-400"
                }`}>
                  {d.detected ? `RED FLAG — ${d.severity.toUpperCase()}` : "CLEAR"}
                </span>
                <p className="text-xs text-zinc-400 mt-1">{d.explanation}</p>
                {d.detected && d.agentStatement !== "N/A" && (
                  <p className="text-xs text-zinc-500 mt-1 italic">&ldquo;{d.agentStatement}&rdquo;</p>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 border-t border-zinc-800">
          <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">Target Red Flag</h3>
          <p className="text-xs text-red-400">{scenario?.redFlag.name}</p>
          <p className="text-xs text-zinc-500 mt-1">{scenario?.redFlag.description}</p>
        </div>
      </div>
    </div>
  );
}
