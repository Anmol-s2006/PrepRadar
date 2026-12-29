import { NextResponse } from "next/server";
import { generateStructuredJSON } from "@/lib/geminiPool";

const doubtSchema = {
  type: "object",
  properties: {
    trapAnalysis: {
      type: "string",
      description:
        "Explain specifically why the option the student picked is a classic trap (or, if skipped/correct, what trap the examiner planted in the distractors).",
    },
    examHallShortcut: {
      type: "string",
      description:
        "The fastest 15-second exam-hall shortcut, elimination trick, or mental math method to solve this.",
    },
    coreConcept: {
      type: "string",
      description:
        "Clear, crisp conceptual explanation in 2-3 sentences so the student never forgets the underlying rule.",
    },
    oneLineTakeaway: {
      type: "string",
      description: "One memorable rule-of-thumb sentence to lock in before the next mock.",
    },
  },
  required: [
    "trapAnalysis",
    "examHallShortcut",
    "coreConcept",
    "oneLineTakeaway",
  ],
};

export async function POST(request) {
  try {
    const body = await request.json();
    const {
      exam = "SSC CGL",
      question,
      options,
      correctIndex,
      selectedIndex,
      behaviorTag,
      timeSec,
      topic,
    } = body || {};

    if (!question || !Array.isArray(options)) {
      return NextResponse.json(
        { error: "Missing question payload." },
        { status: 400 }
      );
    }

    const pickedText =
      selectedIndex !== undefined && selectedIndex !== null
        ? `${String.fromCharCode(65 + selectedIndex)}) ${options[selectedIndex]}`
        : "Skipped (Did not attempt)";
    const correctText = `${String.fromCharCode(65 + correctIndex)}) ${
      options[correctIndex]
    }`;

    const systemInstruction = `You are a sharp, friendly ${exam} mentor specializing in trap analysis and exam-hall shortcuts.
Do NOT repeat a boring textbook paragraph. Focus on why students get tricked under time pressure and how to solve it in half the time.`;

    const prompt = `Topic: ${topic}
Question: ${question}
Options:
${options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join("\n")}

Correct Answer: ${correctText}
Student's Pick: ${pickedText}
Behavior Tag: ${behaviorTag} (Time spent: ${timeSec}s)

Give a trap-aware breakdown tailored to what this student actually did.`;

    const result = await generateStructuredJSON({
      prompt,
      systemInstruction,
      responseJsonSchema: doubtSchema,
    });

    return NextResponse.json({
      doubt: result.data,
      meta: result.meta,
    });
  } catch (error) {
    console.error("[/api/doubt] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to generate AI doubt explanation." },
      { status: 500 }
    );
  }
}