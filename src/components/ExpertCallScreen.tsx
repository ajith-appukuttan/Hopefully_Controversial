"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import type { ServerMessage } from "@/lib/types";

// ---------- SpeechRecognition shim ----------

interface SpeechRecognitionEvent {
  results: {
    [index: number]: { [index: number]: { transcript: string }; isFinal: boolean };
    length: number;
  };
}

interface SpeechRecognitionErrorEvent {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEvent) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition: new () => SpeechRecognitionInstance;
  }
}

// ---------- Component ----------

type CallPhase = "joining" | "connecting" | "active" | "ended";
type CallState = "customer-speaking" | "listening" | "thinking" | "idle";

export default function ExpertCallScreen() {
  const [phase, setPhase] = useState<CallPhase>("joining");
  const [callState, setCallState] = useState<CallState>("idle");
  const [duration, setDuration] = useState(0);
  const [customerName, setCustomerName] = useState("Customer");
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const synthRef = useRef<SpeechSynthesisUtterance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isSupported =
    typeof window !== "undefined" &&
    !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  // Cleanup
  useEffect(() => {
    return () => {
      if (wsRef.current) wsRef.current.close();
      if (recognitionRef.current) recognitionRef.current.abort();
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
      speechSynthesis.cancel();
    };
  }, []);

  // ---------- STT: listen for expert's mic ----------

  const startListeningRef = useRef<() => void>(() => {});

  const startListening = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    // Don't start if customer is speaking
    if (synthRef.current) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onresult = (event) => {
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0].transcript;
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "transcript", text, isFinal: result.isFinal }));
        }
        if (result.isFinal) {
          setCallState("thinking");
        }
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      console.warn("[Expert STT]", event.error);
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      // Auto-restart if we're not waiting for AI response and customer isn't speaking
      if (!synthRef.current) {
        setTimeout(() => startListeningRef.current(), 300);
      }
    };

    recognitionRef.current = recognition;
    setCallState("listening");
    recognition.start();
  }, []);

  useEffect(() => { startListeningRef.current = startListening; }, [startListening]);

  // ---------- TTS: play AI customer voice ----------

  const speak = useCallback((text: string, audioBase64?: string): Promise<void> => {
    return new Promise((resolve) => {
      setCallState("customer-speaking");
      // Stop listening while customer speaks
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }

      const onFinished = () => {
        synthRef.current = null;
        audioRef.current = null;
        setCallState("idle");
        startListeningRef.current();
        resolve();
      };

      // If we have ElevenLabs audio, play it as an audio element
      if (audioBase64) {
        const audio = new Audio(`data:audio/mpeg;base64,${audioBase64}`);
        audioRef.current = audio;
        audio.onended = onFinished;
        audio.onerror = onFinished;
        audio.play().catch(onFinished);
        return;
      }

      // Fallback: browser speechSynthesis
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;

      const voices = speechSynthesis.getVoices();
      const preferred = voices.find(
        (v) => v.name.includes("Samantha") || v.name.includes("Google") || v.name.includes("Natural"),
      );
      if (preferred) utterance.voice = preferred;

      utterance.onend = onFinished;
      utterance.onerror = onFinished;

      synthRef.current = utterance;
      speechSynthesis.speak(utterance);
    });
  }, []);

  // Store latest speak in ref for WS handler
  const speakRef = useRef(speak);
  useEffect(() => { speakRef.current = speak; }, [speak]);

  // ---------- Connect ----------

  const connect = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session");

    if (!sessionId) {
      setError("No session ID in URL");
      return;
    }

    setPhase("connecting");

    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${protocol}://${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log("[Expert] WS connected, joining:", sessionId);
      ws.send(JSON.stringify({ type: "join", role: "expert", sessionId }));
    };

    ws.onmessage = (event) => {
      const msg: ServerMessage = JSON.parse(event.data);
      console.log("[Expert] msg:", msg.type);

      switch (msg.type) {
        case "joined":
          if (msg.customerName) setCustomerName(msg.customerName);
          setPhase("active");
          timerRef.current = setInterval(() => setDuration((d) => d + 1), 1000);
          break;

        case "customer-reply":
          // AI customer response — play via ElevenLabs audio or browser TTS fallback
          console.log("[Expert] Customer says:", msg.text, msg.audio ? "(with audio)" : "(browser TTS)");
          speakRef.current(msg.text, msg.audio);
          break;

        case "call-ended":
          setPhase("ended");
          if (recognitionRef.current) recognitionRef.current.abort();
          if (timerRef.current) clearInterval(timerRef.current);
          speechSynthesis.cancel();
          break;

        case "error":
          setError(msg.message);
          break;

        default:
          break;
      }
    };

    ws.onclose = () => { wsRef.current = null; };
    ws.onerror = (e) => { console.error("[Expert] WS error:", e); };
  }, []);

  // ---------- End call ----------

  const endCall = useCallback(() => {
    if (wsRef.current) wsRef.current.send(JSON.stringify({ type: "end-call" }));
  }, []);

  // ---------- Interrupt customer ----------

  const interruptCustomer = useCallback(() => {
    // Stop ElevenLabs audio if playing
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    // Stop browser TTS if playing
    speechSynthesis.cancel();
    synthRef.current = null;
    setCallState("idle");
    startListeningRef.current();
  }, []);

  // ---------- Format time ----------

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  // ---------- Render ----------

  if (!isSupported) {
    return (
      <div className="text-center p-8">
        <p className="text-red-400">Speech Recognition not supported. Use Chrome or Edge.</p>
      </div>
    );
  }

  const stateLabels: Record<CallState, string> = {
    "customer-speaking": `${customerName} is speaking...`,
    listening: "Listening to you...",
    thinking: `${customerName} is thinking...`,
    idle: "Your turn — speak now",
  };

  const stateColors: Record<CallState, string> = {
    "customer-speaking": "bg-green-500",
    listening: "bg-red-500",
    thinking: "bg-amber-500",
    idle: "bg-indigo-600",
  };

  if (phase === "joining") {
    return (
      <div className="flex flex-col items-center gap-6 p-8">
        <div className="w-20 h-20 rounded-full bg-green-600 flex items-center justify-center text-3xl animate-pulse">
          <span>&#x1F4DE;</span>
        </div>
        <h2 className="text-xl font-semibold">Incoming Customer Call</h2>
        <p className="text-sm text-zinc-400">Click to answer</p>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button
          onClick={connect}
          className="px-8 py-3 rounded-full bg-green-600 text-white font-medium text-lg hover:bg-green-700 transition-colors shadow-lg shadow-green-600/20"
        >
          Answer Call
        </button>
      </div>
    );
  }

  if (phase === "connecting") {
    return (
      <div className="flex flex-col items-center gap-6 p-8">
        <div className="w-20 h-20 rounded-full bg-amber-600 flex items-center justify-center text-3xl animate-pulse">
          <span>&#x1F4DE;</span>
        </div>
        <h2 className="text-xl font-semibold">Connecting...</h2>
      </div>
    );
  }

  if (phase === "ended") {
    return (
      <div className="flex flex-col items-center gap-6 p-8">
        <div className="w-20 h-20 rounded-full bg-zinc-700 flex items-center justify-center text-3xl">
          <span>&#x1F4DE;</span>
        </div>
        <h2 className="text-xl font-semibold">Call Ended</h2>
        <p className="text-sm text-zinc-400">Duration: {formatTime(duration)}</p>
        <p className="text-sm text-zinc-500 mt-4">Thank you. You may close this window.</p>
      </div>
    );
  }

  // ACTIVE CALL
  return (
    <div className="flex flex-col items-center gap-6 p-8">
      {/* Mic indicator */}
      <div className={`relative w-24 h-24 rounded-full flex items-center justify-center text-4xl shadow-lg transition-colors ${stateColors[callState]}`}>
        {(callState === "listening" || callState === "customer-speaking") && (
          <span className="absolute inset-0 rounded-full animate-ping opacity-20 bg-white" />
        )}
        <span className="relative z-10">
          {callState === "customer-speaking" ? "\u{1F50A}" : callState === "listening" ? "\u{1F3A4}" : callState === "thinking" ? "\u{23F3}" : "\u{1F3A4}"}
        </span>
      </div>

      <div className="text-center">
        <h2 className="text-xl font-semibold">Customer Call</h2>
        <p className="text-sm text-zinc-400 mt-1">Connected — {formatTime(duration)}</p>
      </div>

      <p className="text-xs text-zinc-400 font-medium tracking-wide uppercase">
        {stateLabels[callState]}
      </p>

      <div className="flex gap-3">
        {callState === "customer-speaking" && (
          <button
            onClick={interruptCustomer}
            className="px-5 py-2 rounded-full bg-zinc-700 text-zinc-200 text-sm font-medium hover:bg-zinc-600 transition-colors"
          >
            Interrupt
          </button>
        )}
        <button
          onClick={endCall}
          className="px-8 py-3 rounded-full bg-red-600 text-white font-medium hover:bg-red-700 transition-colors shadow-lg shadow-red-600/20"
        >
          End Call
        </button>
      </div>
    </div>
  );
}
