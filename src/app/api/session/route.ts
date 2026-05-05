import { SCENARIOS } from "@/lib/scenarios";

export async function POST(request: Request) {
  try {
    const { scenarioId } = (await request.json()) as { scenarioId: string };

    // Validate scenario
    const scenario = SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) {
      return Response.json({ error: "Invalid scenario" }, { status: 400 });
    }

    // Use global session creator from custom server
    const createSession = globalThis.__createSession;
    if (!createSession) {
      return Response.json(
        { error: "Server not initialized. Use 'npm run dev:server' to start." },
        { status: 500 },
      );
    }

    const sessionId = createSession(scenarioId);

    return Response.json({
      sessionId,
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      customerName: scenario.persona.name,
      difficulty: scenario.difficulty,
    });
  } catch (error) {
    console.error("Session creation error:", error);
    return Response.json({ error: "Failed to create session" }, { status: 500 });
  }
}
