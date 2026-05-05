/**
 * Shared types for WebSocket messages between server, observer, and expert.
 */

// ---------- Session ----------

export interface Session {
  id: string;
  scenarioId: string;
  status: "waiting" | "active" | "ended";
  transcript: TranscriptEntry[];
  detections: RedFlagDetection[];
  createdAt: number;
}

export interface TranscriptEntry {
  speaker: "customer" | "expert";
  text: string;
  timestamp: number;
  isFinal: boolean;
}

export interface RedFlagDetection {
  detected: boolean;
  severity: "none" | "minor" | "major" | "critical";
  explanation: string;
  agentStatement: string;
  timestamp: number;
}

export interface CoachingSummary {
  overallRating: "excellent" | "good" | "needs_improvement" | "failed";
  redFlagsTriggered: number;
  strengths: string[];
  areasForImprovement: string[];
  specificFeedback: string[];
  coachingMessage: string;
}

// ---------- WebSocket Messages (Client → Server) ----------

export type ClientMessage =
  | { type: "join"; role: "observer" | "expert"; sessionId: string }
  | { type: "transcript"; text: string; isFinal: boolean } // Expert's STT result
  | { type: "end-call" };

// ---------- WebSocket Messages (Server → Client) ----------

export type ServerMessage =
  | { type: "joined"; role: "observer" | "expert"; sessionId: string; scenarioId?: string; customerName?: string }
  | { type: "peer-joined"; role: "observer" | "expert" }
  | { type: "peer-left"; role: "observer" | "expert" }
  | { type: "transcript"; speaker: "customer" | "expert"; text: string; isFinal: boolean }
  | { type: "customer-reply"; text: string; audio?: string } // AI customer response — text + optional base64 mp3 audio
  | { type: "detection"; detection: RedFlagDetection }
  | { type: "call-ended" }
  | { type: "error"; message: string };
