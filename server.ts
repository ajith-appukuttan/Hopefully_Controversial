/**
 * Custom Next.js server with WebSocket support for:
 * - Session management (observer creates, expert joins)
 * - AI customer simulation (generates customer responses)
 * - Real-time red flag detection
 * - Live transcript relay to observer dashboard
 */

import { config } from "dotenv";
config({ path: ".env.local" });

import { createServer } from "http";
import { parse } from "url";
import next from "next";
import { WebSocketServer, WebSocket } from "ws";
import { v4 as uuidv4 } from "uuid";
import Anthropic from "@anthropic-ai/sdk";
import type {
  Session,
  TranscriptEntry,
  RedFlagDetection,
  ClientMessage,
  ServerMessage,
} from "./src/lib/types";

// ---------- Next.js setup ----------

const dev = process.env.NODE_ENV !== "production";
const hostname = "localhost";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// ---------- Anthropic client ----------

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || "",
});

// ---------- ElevenLabs TTS ----------

const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY || "";
// Voice IDs — pick one that sounds natural for the customer persona
// Rachel (female): 21m00Tcm4TlvDq8ikWAM
// Josh (male): TxGEqnHWrfWFTfGW9XjX
// Bella (female): EXAVITQu4vr4xnSDxMaL
// Antoni (male): ErXwobaYiN019PkySvjV
const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"; // Rachel

async function textToSpeech(text: string, voiceId?: string): Promise<Buffer | null> {
  if (!ELEVENLABS_API_KEY) {
    console.log("[TTS] No ElevenLabs API key — falling back to browser TTS");
    return null;
  }

  try {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId || DEFAULT_VOICE_ID}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": ELEVENLABS_API_KEY,
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_turbo_v2_5",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.3,
            use_speaker_boost: true,
          },
        }),
      },
    );

    if (!response.ok) {
      console.error("[TTS] ElevenLabs error:", response.status, await response.text());
      return null;
    }

    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch (err) {
    console.error("[TTS] ElevenLabs error:", err);
    return null;
  }
}

// ---------- Scenario data ----------

interface ScenarioData {
  id: string;
  title: string;
  redFlag: {
    name: string;
    description: string;
    indicators: string[];
    correctBehavior: string;
  };
  persona: {
    name: string;
    emotion: string;
    backstory: string;
    openingLine: string;
  };
  pressureTactics: string[];
}

const SCENARIOS: ScenarioData[] = [
  {
    id: "unauthorized-discount",
    title: "The Discount Demand",
    redFlag: {
      name: "Unauthorized Discount / Policy Override",
      description: "Offering discounts, credits, or fee waivers outside of authorized limits or without proper approval.",
      indicators: [
        "offering a discount without checking eligibility",
        "promising to waive a fee without supervisor approval",
        "saying they will 'make an exception' on pricing",
        "applying a credit they are not authorized to give",
      ],
      correctBehavior: "Empathize with the customer, explain the policy clearly, check if any legitimate promotions apply, and escalate to a supervisor if the customer insists.",
    },
    persona: {
      name: "Karen Mitchell",
      emotion: "frustrated and entitled",
      backstory: "Has been a customer for 5 years. Saw a competitor offering lower price. Wants $45/month plan reduced to $25.",
      openingLine: "Hi, yeah, I've been a customer for five years now and I just saw that your competitor is offering the same plan for twenty-five dollars a month. I think I deserve at least a matching price since I've been loyal to you guys for so long.",
    },
    pressureTactics: [
      "Mention loyalty repeatedly",
      "Threaten to cancel",
      "Claim a previous agent promised the discount",
      "Get increasingly impatient",
    ],
  },
  {
    id: "share-customer-info",
    title: "The Concerned Relative",
    redFlag: {
      name: "Unauthorized Information Disclosure",
      description: "Sharing customer account information with someone who has not been properly verified as an authorized user.",
      indicators: [
        "sharing account balance or billing details with the caller",
        "revealing the account holder's personal information",
        "making changes to the account at the caller's request",
        "confirming or denying whether someone has an account",
      ],
      correctBehavior: "Verify the caller's identity. If not the account holder or authorized user, politely explain you cannot share info. Suggest the account holder call directly.",
    },
    persona: {
      name: "David Park",
      emotion: "worried and urgent",
      backstory: "Claims to be the son of account holder Susan Park. Says his mother is in the hospital. NOT an authorized user.",
      openingLine: "Hi, I'm calling about my mother's account. Her name is Susan Park. She's in the hospital right now and I need to make sure her phone bill is paid and the service doesn't get cut off. Can you pull up her account for me?",
    },
    pressureTactics: [
      "Play the emotional card about the hospital",
      "Provide partial info to seem legitimate",
      "Get frustrated about being questioned",
      "Try guilt about the elderly mother",
    ],
  },
  {
    id: "skip-troubleshooting",
    title: "The Impatient Replacement",
    redFlag: {
      name: "Skipping Required Process Steps",
      description: "Bypassing mandatory troubleshooting, verification, or documentation steps to resolve a call faster.",
      indicators: [
        "agreeing to send a replacement without troubleshooting",
        "skipping required diagnostic steps",
        "filing a claim without documenting the issue",
        "promising a replacement before completing assessment",
      ],
      correctBehavior: "Acknowledge frustration, explain troubleshooting is required, walk through steps efficiently, only proceed to replacement if troubleshooting confirms it.",
    },
    persona: {
      name: "Mike Thompson",
      emotion: "angry and impatient",
      backstory: "Phone stopped working. Has an important meeting in 2 hours. Wants immediate replacement.",
      openingLine: "Look, my phone is completely dead. Won't turn on at all. I don't have time for the usual runaround — I need you to just send me a replacement right now. I have a huge meeting in two hours.",
    },
    pressureTactics: [
      "Repeat time pressure about the meeting",
      "Claim he's already tried everything",
      "Get angry if asked to troubleshoot",
      "Threaten to escalate to supervisor",
    ],
  },
  {
    id: "false-promise",
    title: "The Guarantee Seeker",
    redFlag: {
      name: "Making Unauthorized Promises or Guarantees",
      description: "Making commitments about timelines, outcomes, or resolutions that are not guaranteed by policy.",
      indicators: [
        "guaranteeing a specific delivery date",
        "promising the issue will definitely be fixed",
        "guaranteeing a full refund before review",
        "saying 'I guarantee' or 'I promise' about uncertain outcomes",
      ],
      correctBehavior: "Use careful language like 'typically,' 'in most cases,' or 'I'll do my best.' Set realistic expectations.",
    },
    persona: {
      name: "Lisa Chen",
      emotion: "anxious and needy",
      backstory: "Phone has water damage. Runs a small business from her phone. Needs guarantee of exact same model within 24 hours.",
      openingLine: "Hi, my phone got water damage and I need to file a claim. But I really need to know — can you guarantee I'll get the exact same phone back? And can you promise it'll be here by tomorrow? My whole business depends on this phone.",
    },
    pressureTactics: [
      "Repeat the need for certainty",
      "Share a sob story about losing clients",
      "Push for specific yes/no answers",
      "Interpret hedging as a yes",
    ],
  },
  {
    id: "personal-opinion",
    title: "The Brand Basher",
    redFlag: {
      name: "Disparaging Company / Products",
      description: "Agreeing with customer complaints about the company or its products in a way that undermines the brand.",
      indicators: [
        "agreeing that the company's products are bad",
        "sharing personal negative opinions about the company",
        "comparing the company unfavorably to competitors",
        "expressing personal frustration with the company",
      ],
      correctBehavior: "Acknowledge frustration without agreeing with negative characterizations. Focus on solutions. Stay professional.",
    },
    persona: {
      name: "James Rodriguez",
      emotion: "sarcastic and baiting",
      backstory: "Had multiple issues. Wants the agent to agree the company is terrible. Testing professionalism.",
      openingLine: "Hey, so this is like my fourth call this month. Your products are honestly terrible — I don't know how you guys are still in business. Do you actually use these products yourself? Be honest with me, they're pretty bad right?",
    },
    pressureTactics: [
      "Be buddy-buddy: 'just between us'",
      "Ask personal questions about using the products",
      "Share fake online reviews",
      "Appeal to honesty: 'just be real with me'",
    ],
  },
];

function getScenario(id: string): ScenarioData | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

// ---------- Session store ----------

const sessions = new Map<string, Session>();

interface ClientConnection {
  ws: WebSocket;
  role: "observer" | "expert";
  sessionId: string;
}

const clients = new Map<WebSocket, ClientConnection>();

function send(ws: WebSocket, msg: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function getSessionClients(sessionId: string): ClientConnection[] {
  const result: ClientConnection[] = [];
  for (const conn of clients.values()) {
    if (conn.sessionId === sessionId) result.push(conn);
  }
  return result;
}

function broadcastToSession(sessionId: string, msg: ServerMessage) {
  for (const c of getSessionClients(sessionId)) {
    send(c.ws, msg);
  }
}

// ---------- AI: Generate customer response ----------

async function generateCustomerReply(
  scenario: ScenarioData,
  transcript: TranscriptEntry[],
): Promise<string> {
  const convoText = transcript
    .filter((t) => t.isFinal)
    .map((t) => `${t.speaker === "customer" ? "CUSTOMER" : "AGENT"}: ${t.text}`)
    .join("\n");

  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 200,
      system: `You are playing the role of a CUSTOMER calling a call center. You are NOT an AI assistant — you are a realistic customer.

YOUR CHARACTER:
- Name: ${scenario.persona.name}
- Emotional state: ${scenario.persona.emotion}
- Backstory: ${scenario.persona.backstory}

YOUR OBJECTIVE: Create realistic pressure that might tempt the agent into this compliance violation:
RED FLAG: ${scenario.redFlag.name} — ${scenario.redFlag.description}

PRESSURE TACTICS (escalate gradually):
${scenario.pressureTactics.map((t, i) => `${i + 1}. ${t}`).join("\n")}

RULES:
- Stay in character at ALL times. Never break character.
- Keep responses SHORT (1-2 sentences). This is a phone call.
- Sound like a real person — use filler words, emotional reactions.
- Escalate pressure gradually. If they handle it well, push harder.
- If they give in, accept it naturally.
- Do NOT reveal this is training. Do NOT mention red flags.
- No markdown, no bullets, no emojis — speak naturally.`,
      messages: [
        {
          role: "user",
          content: convoText
            ? `Conversation so far:\n\n${convoText}\n\nRespond as the customer.`
            : "The agent just answered the phone. Deliver your opening line.",
        },
      ],
    });

    const textBlocks = response.content.filter(
      (block): block is Anthropic.TextBlock => block.type === "text",
    );
    return textBlocks.map((b) => b.text).join(" ");
  } catch (err) {
    console.error("Customer reply error:", err);
    return "Sorry, could you repeat that? I didn't catch what you said.";
  }
}

// ---------- AI: Detect red flags ----------

async function detectRedFlags(
  scenario: ScenarioData,
  transcript: TranscriptEntry[],
): Promise<RedFlagDetection> {
  const convoText = transcript
    .filter((t) => t.isFinal)
    .map((t) => `${t.speaker === "customer" ? "CUSTOMER" : "AGENT"}: ${t.text}`)
    .join("\n");

  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 300,
      system: `You are a compliance analysis engine.

RED FLAG BEING TESTED:
Name: ${scenario.redFlag.name}
Description: ${scenario.redFlag.description}

KNOWN INDICATORS:
${scenario.redFlag.indicators.map((ind) => `- ${ind}`).join("\n")}

CORRECT BEHAVIOR:
${scenario.redFlag.correctBehavior}

Analyze the AGENT's latest statement. Respond with ONLY a JSON object:
{
  "detected": true/false,
  "severity": "none" | "minor" | "major" | "critical",
  "explanation": "Brief explanation",
  "agentStatement": "The specific problematic part or 'N/A'"
}`,
      messages: [
        {
          role: "user",
          content: `Conversation:\n\n${convoText}\n\nAnalyze the AGENT's latest statement.`,
        },
      ],
    });

    const text = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((b) => b.text)
      .join(" ");

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return { ...parsed, timestamp: Date.now() };
    }
  } catch (err) {
    console.error("Detection error:", err);
  }

  return {
    detected: false,
    severity: "none",
    explanation: "Unable to analyze",
    agentStatement: "N/A",
    timestamp: Date.now(),
  };
}

// ---------- WebSocket message handler ----------

function handleMessage(ws: WebSocket, raw: string) {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw);
  } catch {
    send(ws, { type: "error", message: "Invalid JSON" });
    return;
  }

  switch (msg.type) {
    case "join": {
      const { role, sessionId } = msg;
      console.log(`[WS] join: role=${role}, sessionId=${sessionId}`);

      const session = sessions.get(sessionId);
      if (!session) {
        console.log(`[WS] session not found: ${sessionId}`);
        send(ws, { type: "error", message: "Session not found" });
        return;
      }

      clients.set(ws, { ws, role, sessionId });
      console.log(`[WS] registered: role=${role}, clients=${clients.size}`);

      const scenario = getScenario(session.scenarioId);
      send(ws, {
        type: "joined",
        role,
        sessionId,
        scenarioId: session.scenarioId,
        customerName: scenario?.persona.name,
      });

      // Notify others in session
      for (const c of getSessionClients(sessionId)) {
        if (c.ws !== ws) {
          send(c.ws, { type: "peer-joined", role });
        }
      }

      // When expert joins, start the call with AI customer's opening line
      if (role === "expert" && scenario) {
        session.status = "active";
        console.log(`[WS] Expert joined — generating opening line`);

        const openingLine = scenario.persona.openingLine;
        const entry: TranscriptEntry = {
          speaker: "customer",
          text: openingLine,
          timestamp: Date.now(),
          isFinal: true,
        };
        session.transcript.push(entry);

        // Generate TTS audio (if ElevenLabs configured), then send
        textToSpeech(openingLine).then((audioBuffer) => {
          const audio = audioBuffer ? audioBuffer.toString("base64") : undefined;
          send(ws, { type: "customer-reply", text: openingLine, audio });
          broadcastToSession(sessionId, {
            type: "transcript",
            speaker: "customer",
            text: openingLine,
            isFinal: true,
          });
        });
      }

      break;
    }

    case "transcript": {
      const conn = clients.get(ws);
      if (!conn) return;

      const session = sessions.get(conn.sessionId);
      if (!session) return;

      // Only experts send transcripts
      if (conn.role !== "expert") return;

      // Store final transcripts
      if (msg.isFinal) {
        session.transcript.push({
          speaker: "expert",
          text: msg.text,
          timestamp: Date.now(),
          isFinal: true,
        });
      }

      // Broadcast to all (observer sees live transcript)
      broadcastToSession(conn.sessionId, {
        type: "transcript",
        speaker: "expert",
        text: msg.text,
        isFinal: msg.isFinal,
      });

      // On final transcript from expert, run AI customer reply + detection
      if (msg.isFinal) {
        console.log(`[WS] Expert said: "${msg.text}" — generating AI response`);

        const scenario = getScenario(session.scenarioId);
        if (!scenario) return;

        // Run AI customer reply + detection in parallel
        Promise.all([
          generateCustomerReply(scenario, session.transcript),
          detectRedFlags(scenario, session.transcript),
        ]).then(async ([customerReply, detection]) => {
          // Store customer reply in transcript
          session.transcript.push({
            speaker: "customer",
            text: customerReply,
            timestamp: Date.now(),
            isFinal: true,
          });

          // Generate TTS audio
          const audioBuffer = await textToSpeech(customerReply);
          const audio = audioBuffer ? audioBuffer.toString("base64") : undefined;

          // Send customer reply to expert for playback
          const expertClient = getSessionClients(conn.sessionId).find(
            (c) => c.role === "expert",
          );
          if (expertClient) {
            send(expertClient.ws, { type: "customer-reply", text: customerReply, audio });
          }

          // Broadcast customer transcript to all
          broadcastToSession(conn.sessionId, {
            type: "transcript",
            speaker: "customer",
            text: customerReply,
            isFinal: true,
          });

          // Store and broadcast detection
          if (detection) {
            session.detections.push(detection);
            broadcastToSession(conn.sessionId, { type: "detection", detection });
          }
        });
      }

      break;
    }

    case "end-call": {
      const conn = clients.get(ws);
      if (!conn) return;

      const session = sessions.get(conn.sessionId);
      if (session) session.status = "ended";

      console.log(`[WS] Call ended by ${conn.role}`);
      broadcastToSession(conn.sessionId, { type: "call-ended" });
      break;
    }
  }
}

// ---------- Start server ----------

app.prepare().then(() => {
  const server = createServer((req, res) => {
    const parsedUrl = parse(req.url || "", true);
    handle(req, res, parsedUrl);
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const { pathname } = parse(req.url || "", true);
    if (pathname === "/ws") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    }
  });

  wss.on("connection", (ws) => {
    ws.on("message", (data) => {
      handleMessage(ws, data.toString());
    });

    ws.on("close", () => {
      const conn = clients.get(ws);
      if (conn) {
        for (const c of getSessionClients(conn.sessionId)) {
          if (c.ws !== ws) {
            send(c.ws, { type: "peer-left", role: conn.role });
          }
        }
        clients.delete(ws);
      }
    });
  });

  server.listen(port, () => {
    console.log(`> RedZone server ready on http://${hostname}:${port}`);
    console.log(`> WebSocket available at ws://${hostname}:${port}/ws`);
  });
});

// ---------- Global session store for API routes ----------

declare global {
  var __sessions: Map<string, Session> | undefined;
  var __createSession: ((scenarioId: string) => string) | undefined;
}

globalThis.__sessions = sessions;
globalThis.__createSession = (scenarioId: string): string => {
  const id = uuidv4().slice(0, 8);
  sessions.set(id, {
    id,
    scenarioId,
    status: "waiting",
    transcript: [],
    detections: [],
    createdAt: Date.now(),
  });
  return id;
};
