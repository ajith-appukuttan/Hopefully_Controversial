import type { Session } from "./types";

declare global {
  var __sessions: Map<string, Session> | undefined;
  var __createSession: ((scenarioId: string) => string) | undefined;
}

export {};
