import { generateCoachingSummary } from "@/lib/claude";
import { getScenarioById } from "@/lib/scenarios";
import type { Session } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const { sessionId } = (await request.json()) as { sessionId: string };

    // Get session from global store
    const sessions = globalThis.__sessions;
    if (!sessions) {
      return Response.json(
        { error: "Server not initialized" },
        { status: 500 },
      );
    }

    const session: Session | undefined = sessions.get(sessionId);
    if (!session) {
      return Response.json({ error: "Session not found" }, { status: 404 });
    }

    const scenario = getScenarioById(session.scenarioId);
    if (!scenario) {
      return Response.json({ error: "Scenario not found" }, { status: 404 });
    }

    // Convert transcript to ChatMessage format for the coaching engine
    const chatMessages = session.transcript
      .filter((t) => t.isFinal)
      .map((t) => ({
        role: (t.speaker === "expert" ? "user" : "assistant") as "user" | "assistant",
        content: t.text,
      }));

    const coaching = await generateCoachingSummary(
      chatMessages,
      scenario,
      session.detections.map((d) => ({
        detected: d.detected,
        severity: d.severity,
        explanation: d.explanation,
        agentStatement: d.agentStatement,
      })),
    );

    return Response.json({
      coaching,
      transcript: session.transcript.filter((t) => t.isFinal),
      detections: session.detections,
    });
  } catch (error) {
    console.error("Coaching API error:", error);
    return Response.json(
      { error: "Failed to generate coaching" },
      { status: 500 },
    );
  }
}
