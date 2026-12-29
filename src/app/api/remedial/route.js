import { NextResponse } from "next/server";
import { generateStructuredJSON } from "@/lib/geminiPool";

const remedialSchema = {
  type: "object",
  properties: {
    sprintTitle: {
      type: "string",
      description: "Short catchy title for this targeted remedial mini-test.",
    },
    focusSummary: {
      type: "string",
      description: "One sentence explaining what traps/topics this sprint targets.",
    },
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          section: { type: "string" },
          topic: { type: "string" },
          difficulty: {
            type: "string",
            enum: ["Easy", "Medium", "Hard"],
          },
          question: { type: "string" },
          options: {
            type: "array",
            items: { type: "string" },
            description: "Exactly 4 distinct answer choices.",
          },
          correctIndex: {
            type: "integer",
            minimum: 0,
            maximum: 3,
          },
          explanation: {
            type: "string",
            description: "Crisp step-by-step solution with the fastest exam-hall method.",
          },
        },
        required: [
          "section",
          "topic",
          "difficulty",
          "question",
          "options",
          "correctIndex",
          "explanation",
        ],
      },
    },
  },
  required: ["sprintTitle", "focusSummary", "questions"],
};

export async function POST(request) {
  try {
    const body = await request.json();
    const {
      exam = "SSC CGL",
      weakTopics = [],
      topMistakes = [],
      allSections = [],
      positiveMarks = 2,
      negativeMarks = 0.5,
    } = body || {};

    const hasWeaknesses = weakTopics.length > 0 || topMistakes.length > 0;

    const systemInstruction = `You are a senior Indian competitive exam question setter (${exam}).
Generate EXACTLY 5 original, mathematically/factually verified multiple-choice questions for a 5-minute Remedial Sprint.
Rules:
- Every question MUST have exactly 4 distinct options and a 100% verified correctIndex (0, 1, 2, or 3).
- Double-check all math calculations and factual dates/articles before setting correctIndex.
- Include realistic distractors (common trap options students fall for under time pressure).
- Keep questions concise and exam-accurate.`;

    const prompt = hasWeaknesses
      ? `Create a 5-question ${exam} Remedial Sprint targeting these exact weak topics and behavioral mistake patterns:\nWeak Topics: ${JSON.stringify(
          weakTopics.slice(0, 5)
        )}\nRecent Mistakes: ${JSON.stringify(topMistakes.slice(0, 5))}`
      : `The student scored 100% on their last ${exam} mock! Create a 5-question Hard "Level-Up Challenge Sprint" across these sections: ${JSON.stringify(
          allSections
        )}.`;

    const result = await generateStructuredJSON({
      prompt,
      systemInstruction,
      responseJsonSchema: remedialSchema,
    });

    const rawQuestions = (result.data.questions || [])
      .filter(
        (q) =>
          Array.isArray(q.options) &&
          q.options.length === 4 &&
          q.correctIndex >= 0 &&
          q.correctIndex <= 3
      )
      .slice(0, 5)
      .map((q, idx) => ({
        ...q,
        id: `rq${idx + 1}`,
      }));

    if (rawQuestions.length === 0) {
      throw new Error("AI generated invalid question format. Please retry.");
    }

    const uniqueSections = [...new Set(rawQuestions.map((q) => q.section))];

    const remedialTest = {
      id: `remedial-${Date.now()}`,
      title: result.data.sprintTitle || `${exam} AI Remedial Sprint`,
      focusSummary: result.data.focusSummary || "",
      exam,
      isRemedial: true,
      durationMinutes: 5,
      positiveMarks,
      negativeMarks,
      sections: uniqueSections,
      questions: rawQuestions,
    };

    return NextResponse.json({
      test: remedialTest,
      meta: result.meta,
    });
  } catch (error) {
    console.error("[/api/remedial] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to generate remedial sprint." },
      { status: 500 }
    );
  }
}