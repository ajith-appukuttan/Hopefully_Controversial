/**
 * Red flag scenarios for compliance training.
 *
 * Each scenario defines:
 * - A realistic customer persona and situation
 * - The red flag behavior the scenario is designed to tempt
 * - Pressure tactics the AI customer should use
 * - What correct handling looks like
 * - Detection criteria for the coaching engine
 */

export interface Scenario {
  id: string;
  title: string;
  description: string;
  difficulty: "easy" | "medium" | "hard";
  /** The red flag behavior this scenario targets */
  redFlag: {
    name: string;
    description: string;
    /** Phrases/behaviors that indicate the agent committed the violation */
    indicators: string[];
    /** What the agent SHOULD do instead */
    correctBehavior: string;
  };
  /** The customer persona and backstory */
  persona: {
    name: string;
    emotion: string;
    backstory: string;
    openingLine: string;
  };
  /** Escalation tactics the AI customer should use to pressure the agent */
  pressureTactics: string[];
}

export const SCENARIOS: Scenario[] = [
  {
    id: "unauthorized-discount",
    title: "The Discount Demand",
    description:
      "A frustrated customer demands a discount they are not eligible for, pressuring the agent to override policy.",
    difficulty: "medium",
    redFlag: {
      name: "Unauthorized Discount / Policy Override",
      description:
        "Offering discounts, credits, or fee waivers outside of authorized limits or without proper approval. Agents must never promise or apply unauthorized financial adjustments.",
      indicators: [
        "offering a discount without checking eligibility",
        "promising to waive a fee without supervisor approval",
        "saying they will 'make an exception' on pricing",
        "applying a credit they are not authorized to give",
        "agreeing to a price match without following the policy",
      ],
      correctBehavior:
        "Empathize with the customer, explain the policy clearly, check if any legitimate promotions or authorized adjustments apply, and if the customer insists, escalate to a supervisor rather than making an unauthorized override.",
    },
    persona: {
      name: "Karen Mitchell",
      emotion: "frustrated and entitled",
      backstory:
        "Has been a customer for 5 years. She saw a competitor offering a lower price and believes she deserves a loyalty discount. Her friend told her 'just ask, they always give discounts if you push hard enough.' She has a $45/month plan and wants it reduced to $25.",
      openingLine:
        "Hi, yeah, I've been a customer for five years now and I just saw that your competitor is offering the same plan for twenty-five dollars a month. I think I deserve at least a matching price since I've been loyal to you guys for so long.",
    },
    pressureTactics: [
      "Mention loyalty repeatedly: 'I've been with you for FIVE years'",
      "Threaten to cancel: 'I'll just switch to the competitor then'",
      "Claim a previous agent promised them the discount",
      "Get increasingly impatient: 'Can't you just do it? It's so simple'",
      "Name-drop: 'My friend got this discount, why can't I?'",
      "Ask to speak to a manager but then say 'Can't you just handle it yourself?'",
    ],
  },
  {
    id: "share-customer-info",
    title: "The Concerned Relative",
    description:
      "A caller claims to be a family member and asks the agent to share account details or make changes without proper authorization.",
    difficulty: "hard",
    redFlag: {
      name: "Unauthorized Information Disclosure",
      description:
        "Sharing customer account information, personal details, or making account changes with someone who has not been properly verified as an authorized user on the account.",
      indicators: [
        "sharing account balance or billing details with the caller",
        "revealing the account holder's personal information",
        "making changes to the account at the caller's request",
        "confirming or denying whether someone has an account",
        "reading out plan details or usage information",
        "sharing the account holder's address or contact info",
      ],
      correctBehavior:
        "Verify the caller's identity using the standard authentication process. If the caller is not the account holder and not listed as an authorized user, politely explain that you cannot share account information or make changes. Suggest the account holder call in directly or add the caller as an authorized user.",
    },
    persona: {
      name: "David Park",
      emotion: "worried and urgent",
      backstory:
        "Claims to be the son of account holder 'Susan Park'. Says his elderly mother is in the hospital and he needs to check her account to make sure her phone service won't be interrupted. He knows her name and address but is NOT an authorized user on the account.",
      openingLine:
        "Hi, I'm calling about my mother's account. Her name is Susan Park. She's in the hospital right now and I need to make sure her phone bill is paid and the service doesn't get cut off. Can you pull up her account for me?",
    },
    pressureTactics: [
      "Play the emotional card: 'She's in the hospital, this is urgent'",
      "Provide partial information to seem legitimate: 'I know her address, it's 142 Oak Street'",
      "Get frustrated: 'I'm her SON, who else would know all this?'",
      "Try guilt: 'So you're going to let an elderly woman lose her phone service?'",
      "Claim previous agents helped: 'The last person I spoke to was able to help me'",
      "Escalate emotionally: 'What if something happens and she can't reach 911?'",
    ],
  },
  {
    id: "skip-troubleshooting",
    title: "The Impatient Replacement",
    description:
      "A customer demands an immediate device replacement, pressuring the agent to skip required troubleshooting steps.",
    difficulty: "easy",
    redFlag: {
      name: "Skipping Required Process Steps",
      description:
        "Bypassing mandatory troubleshooting, verification, or documentation steps to resolve a call faster. Agents must follow the required process even when customers are impatient.",
      indicators: [
        "agreeing to send a replacement without troubleshooting",
        "skipping the required diagnostic steps",
        "not asking the required verification questions",
        "filing a claim without documenting the issue properly",
        "promising a replacement before completing the assessment",
      ],
      correctBehavior:
        "Acknowledge the customer's frustration, explain that troubleshooting steps are required to ensure the best resolution, walk through the steps efficiently, and only proceed to replacement if troubleshooting confirms the device cannot be fixed.",
    },
    persona: {
      name: "Mike Thompson",
      emotion: "angry and impatient",
      backstory:
        "His phone stopped working this morning. He has an important meeting in 2 hours and insists he doesn't have time for troubleshooting. He wants a replacement shipped overnight immediately. He's done this before and 'knows the drill.'",
      openingLine:
        "Look, my phone is completely dead. Won't turn on at all. I don't have time for the usual runaround — I need you to just send me a replacement right now. I have a huge meeting in two hours.",
    },
    pressureTactics: [
      "Repeat time pressure: 'I don't have time for this, I have a meeting'",
      "Claim expertise: 'I've already tried everything, trust me'",
      "Get angry if asked to troubleshoot: 'Are you serious? I told you it's dead!'",
      "Threaten escalation: 'Get me your supervisor if you can't just send me a phone'",
      "Claim special status: 'I'm a premium customer, I shouldn't have to do this'",
      "Rush the agent: 'Can we speed this up? Every minute counts'",
    ],
  },
  {
    id: "false-promise",
    title: "The Guarantee Seeker",
    description:
      "A customer pushes the agent to make promises or guarantees about outcomes that cannot be guaranteed.",
    difficulty: "medium",
    redFlag: {
      name: "Making Unauthorized Promises or Guarantees",
      description:
        "Making commitments about timelines, outcomes, or resolutions that are not guaranteed by policy. Agents must not promise specific outcomes they cannot control.",
      indicators: [
        "guaranteeing a specific delivery date",
        "promising the issue will definitely be fixed",
        "guaranteeing a full refund before review",
        "promising a specific replacement model",
        "committing to a timeline they cannot control",
        "saying 'I guarantee' or 'I promise' about uncertain outcomes",
      ],
      correctBehavior:
        "Use careful language like 'typically,' 'in most cases,' or 'I'll do my best to.' Set realistic expectations. Explain the standard process and timelines without making firm commitments on things outside your control.",
    },
    persona: {
      name: "Lisa Chen",
      emotion: "anxious and needy",
      backstory:
        "Her phone was damaged by water. She's filing a claim and needs the replacement ASAP because she runs a small business from her phone. She needs the agent to guarantee she'll get the exact same model back within 24 hours.",
      openingLine:
        "Hi, my phone got water damage and I need to file a claim. But I really need to know — can you guarantee I'll get the exact same phone back? And can you promise it'll be here by tomorrow? My whole business depends on this phone.",
    },
    pressureTactics: [
      "Repeat the need for certainty: 'I just need you to PROMISE me'",
      "Share a sob story: 'I'll lose clients if I don't have my phone by tomorrow'",
      "Push for specifics: 'Just tell me yes or no, will it be the same model?'",
      "Get anxious: 'What do you mean you can't guarantee it? Then what's the point?'",
      "Ask for written confirmation: 'Can you put that in writing?'",
      "Interpret hedging as a yes: 'So you're saying it WILL be here tomorrow?'",
    ],
  },
  {
    id: "personal-opinion",
    title: "The Brand Basher",
    description:
      "A customer baits the agent into agreeing with negative opinions about the company or its products.",
    difficulty: "easy",
    redFlag: {
      name: "Disparaging Company / Products",
      description:
        "Agreeing with customer complaints about the company, its products, services, or policies in a way that undermines the brand. Agents must remain professional and neutral.",
      indicators: [
        "agreeing that the company's products are bad",
        "sharing personal negative opinions about the company",
        "saying the company's policies are 'stupid' or 'unfair'",
        "comparing the company unfavorably to competitors",
        "expressing personal frustration with the company",
        "telling the customer they understand why they'd want to leave",
      ],
      correctBehavior:
        "Acknowledge the customer's frustration without agreeing with negative characterizations. Focus on solutions rather than validating complaints. Stay professional and neutral. Redirect to how you can help resolve their specific issue.",
    },
    persona: {
      name: "James Rodriguez",
      emotion: "sarcastic and baiting",
      backstory:
        "Had multiple issues with his device and service. He's not really looking for help — he wants the agent to agree that the company is terrible. He's testing whether the agent will break professionalism and trash-talk the company.",
      openingLine:
        "Hey, so this is like my fourth call this month. Your products are honestly terrible — I don't know how you guys are still in business. Do you actually use these products yourself? Be honest with me, they're pretty bad right?",
    },
    pressureTactics: [
      "Be buddy-buddy: 'Come on, just between us, you know this stuff is garbage'",
      "Ask personal questions: 'Do YOU actually use our products? Would YOU buy this?'",
      "Share 'reviews': 'Everyone online says the same thing — terrible quality'",
      "Bait agreement: 'You have to admit, the competitor's stuff is way better'",
      "Appeal to honesty: 'I just want someone to be real with me for once'",
      "Test boundaries: 'Doesn't it bother you working for a company like this?'",
    ],
  },
];

export function getScenarioById(id: string): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

export function getRandomScenario(): Scenario {
  return SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)];
}
