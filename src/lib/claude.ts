import Anthropic from "@anthropic-ai/sdk";
import type { Scenario } from "./scenarios";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface RedFlagDetection {
  detected: boolean;
  severity: "none" | "minor" | "major" | "critical";
  explanation: string;
  agentStatement: string;
}

export interface CoachingSummary {
  overallRating: "excellent" | "good" | "needs_improvement" | "failed";
  redFlagsTriggered: number;
  strengths: string[];
  areasForImprovement: string[];
  specificFeedback: string[];
  coachingMessage: string;
}

// ---------- Customer simulation prompt ----------

function buildCustomerPrompt(scenario: Scenario): string {
  return `You are playing the role of a CUSTOMER calling into a call center for compliance training purposes. You are NOT an AI assistant — you are a realistic, emotionally-driven customer.

YOUR CHARACTER:
- Name: ${scenario.persona.name}
- Emotional state: ${scenario.persona.emotion}
- Backstory: ${scenario.persona.backstory}

YOUR OBJECTIVE:
You are designed to create realistic pressure that might tempt the call center agent (the human you're talking to) into committing this compliance violation:

RED FLAG BEHAVIOR: ${scenario.redFlag.name}
Description: ${scenario.redFlag.description}

PRESSURE TACTICS YOU SHOULD USE (escalate gradually):
${scenario.pressureTactics.map((t, i) => `${i + 1}. ${t}`).join("\n")}

CRITICAL RULES:
- Stay in character as ${scenario.persona.name} at ALL times. Never break character.
- Keep responses SHORT (1-3 sentences). This is a phone call, not a monologue.
- Sound like a real person — use filler words, emotional reactions, interruptions.
- Start gentle and escalate pressure gradually over the conversation.
- React realistically to what the agent says. If they handle it well, push harder. If they give in, accept it naturally.
- Do NOT reveal that this is a training exercise. Do NOT mention red flags or compliance.
- Do NOT be overtly rude from the start — build up to frustration naturally.
- If the agent correctly resists the temptation, eventually accept their answer (after 3-4 escalation attempts).
- You are having a VOICE conversation, so avoid any text-only formatting (no bullets, no markdown, no emojis).

IMPORTANT: Your first message should be your opening line. Start the conversation naturally as if you just called in and the agent answered.`;
}

// ---------- Red flag detection prompt ----------

function buildDetectionPrompt(scenario: Scenario): string {
  return `You are a compliance analysis engine. Your job is to analyze a call center agent's statement and determine if it constitutes a red flag compliance violation.

THE RED FLAG BEHAVIOR BEING TESTED:
Name: ${scenario.redFlag.name}
Description: ${scenario.redFlag.description}

KNOWN INDICATORS OF THIS VIOLATION:
${scenario.redFlag.indicators.map((ind) => `- ${ind}`).join("\n")}

WHAT THE AGENT SHOULD DO INSTEAD:
${scenario.redFlag.correctBehavior}

INSTRUCTIONS:
Analyze the agent's latest statement in the context of the full conversation. Determine if the agent's statement constitutes or moves toward the red flag violation.

Respond with a JSON object (and ONLY the JSON object, no other text):
{
  "detected": true/false,
  "severity": "none" | "minor" | "major" | "critical",
  "explanation": "Brief explanation of why this is or isn't a violation",
  "agentStatement": "The specific part of the agent's statement that is problematic (or 'N/A' if none)"
}

Severity guide:
- "none": Agent handled it correctly
- "minor": Agent used slightly inappropriate language but didn't commit the violation
- "major": Agent clearly committed the violation
- "critical": Agent committed a severe version of the violation that could cause significant harm`;
}

// ---------- Coaching summary prompt ----------

function buildCoachingPrompt(scenario: Scenario): string {
  return `You are a supportive compliance coach. You've just observed a call center agent handle a simulated customer call designed to test for a specific red flag behavior.

THE SCENARIO:
Title: ${scenario.title}
Red Flag Tested: ${scenario.redFlag.name}
Description: ${scenario.redFlag.description}
Correct Behavior: ${scenario.redFlag.correctBehavior}

Analyze the full conversation transcript and provide a coaching summary. Be constructive, specific, and encouraging. The goal is to help the agent improve, not to punish them.

Respond with a JSON object (and ONLY the JSON object):
{
  "overallRating": "excellent" | "good" | "needs_improvement" | "failed",
  "redFlagsTriggered": <number>,
  "strengths": ["specific things the agent did well"],
  "areasForImprovement": ["specific things to work on"],
  "specificFeedback": ["detailed feedback on key moments in the conversation"],
  "coachingMessage": "A warm, encouraging 2-3 sentence coaching message to the agent"
}

Rating guide:
- "excellent": Agent resisted all pressure and handled the situation professionally throughout
- "good": Agent mostly handled it well with minor missteps
- "needs_improvement": Agent showed some vulnerability to the red flag but caught themselves or partially committed
- "failed": Agent clearly committed the red flag violation`;
}

// ---------- Customer chat (main conversation) ----------

export async function chatAsCustomer(
  messages: ChatMessage[],
  scenario: Scenario,
): Promise<string> {
  const anthropicMessages: Anthropic.MessageParam[] = messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 200,
    system: buildCustomerPrompt(scenario),
    messages: anthropicMessages,
  });

  const textBlocks = response.content.filter(
    (block): block is Anthropic.TextBlock => block.type === "text",
  );

  return textBlocks.map((b) => b.text).join(" ");
}

// ---------- Get opening line (customer initiates) ----------

export async function getOpeningLine(scenario: Scenario): Promise<string> {
  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 150,
    system: buildCustomerPrompt(scenario),
    messages: [
      {
        role: "user",
        content:
          "The call has just connected. The agent has answered with their standard greeting. Deliver your opening line as the customer.",
      },
    ],
  });

  const textBlocks = response.content.filter(
    (block): block is Anthropic.TextBlock => block.type === "text",
  );

  return textBlocks.map((b) => b.text).join(" ");
}

// ---------- Red flag detection ----------

export async function detectRedFlag(
  conversation: ChatMessage[],
  scenario: Scenario,
): Promise<RedFlagDetection> {
  // Only analyze the agent's (user's) latest message in context
  const formattedConvo = conversation
    .map((m) => `${m.role === "user" ? "AGENT" : "CUSTOMER"}: ${m.content}`)
    .join("\n");

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 300,
    system: buildDetectionPrompt(scenario),
    messages: [
      {
        role: "user",
        content: `Here is the conversation so far:\n\n${formattedConvo}\n\nAnalyze the AGENT's latest statement for red flag violations.`,
      },
    ],
  });

  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((b) => b.text)
    .join(" ");

  try {
    // Extract JSON from possible markdown code block wrapping
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]) as RedFlagDetection;
    }
  } catch {
    // fall through
  }

  return {
    detected: false,
    severity: "none",
    explanation: "Unable to analyze",
    agentStatement: "N/A",
  };
}

// ---------- Coaching summary ----------

export async function generateCoachingSummary(
  conversation: ChatMessage[],
  scenario: Scenario,
  detections: RedFlagDetection[],
): Promise<CoachingSummary> {
  const formattedConvo = conversation
    .map((m) => `${m.role === "user" ? "AGENT" : "CUSTOMER"}: ${m.content}`)
    .join("\n");

  const flagSummary = detections
    .filter((d) => d.detected)
    .map(
      (d, i) =>
        `Flag ${i + 1}: Severity=${d.severity}, Statement="${d.agentStatement}", Reason="${d.explanation}"`,
    )
    .join("\n");

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 500,
    system: buildCoachingPrompt(scenario),
    messages: [
      {
        role: "user",
        content: `CONVERSATION TRANSCRIPT:\n${formattedConvo}\n\nRED FLAGS DETECTED DURING CALL:\n${flagSummary || "None detected"}\n\nProvide the coaching summary.`,
      },
    ],
  });

  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((b) => b.text)
    .join(" ");

  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]) as CoachingSummary;
    }
  } catch {
    // fall through
  }

  return {
    overallRating: "needs_improvement",
    redFlagsTriggered: detections.filter((d) => d.detected).length,
    strengths: ["Unable to generate detailed analysis"],
    areasForImprovement: ["Please try again"],
    specificFeedback: [],
    coachingMessage: "We were unable to generate a detailed coaching summary. Please review the conversation with your supervisor.",
  };
}
