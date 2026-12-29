import { NextResponse } from "next/server";
import { generateStructuredJSON } from "@/lib/geminiPool";

const diagnosticReportSchema = {
  type: "object",
  properties: {
    headlineVerdict: {
      type: "string",
      description: "One sharp, direct sentence summarizing the test performance.",
    },
    overallSummary: {
      type: "string",
      description:
        "2-3 sentences diagnosing how behavioral patterns (time traps, rushing, second-guessing) impacted the final score.",
    },
    biggestScoreLeak: {
      type: "string",
      description:
        "The single highest-ROI mistake pattern costing the student the most marks.",
    },
    sectionInsights: {
      type: "array",
      items: {
        type: "object",
        properties: {
          section: { type: "string" },
          status: {
            type: "string",
            enum: ["Strong", "Needs Polish", "Critical"],
          },
          diagnosis: {
            type: "string",
            description: "Specific observation using their accuracy, time, and topics.",
          },
          actionableTip: {
            type: "string",
            description: "One concrete fix to apply in the next mock.",
          },
        },
        required: ["section", "status", "diagnosis", "actionableTip"],
      },
    },
    examHallStrategy: {
      type: "object",
      properties: {
        recommendedAttemptOrder: {
          type: "array",
          items: { type: "string" },
          description: "Best order to attempt the exam sections based on accuracy and speed.",
        },
        sectionTimeCaps: {
          type: "array",
          items: {
            type: "object",
            properties: {
              section: { type: "string" },
              suggestedMinutes: { type: "number" },
              reason: { type: "string" },
            },
            required: ["section", "suggestedMinutes", "reason"],
          },
        },
        hardSkipRules: {
          type: "array",
          items: { type: "string" },
          description: "3 crisp, numbers-based exam-hall rules for when to skip or lock an answer.",
        },
      },
      required: ["recommendedAttemptOrder", "sectionTimeCaps", "hardSkipRules"],
    },
    threeDayPlan: {
      type: "array",
      items: {
        type: "object",
        properties: {
          day: { type: "string" },
          focusTopic: { type: "string" },
          drillTask: { type: "string" },
        },
        required: ["day", "focusTopic", "drillTask"],
      },
    },
  },
  required: [
    "headlineVerdict",
    "overallSummary",
    "biggestScoreLeak",
    "sectionInsights",
    "examHallStrategy",
    "threeDayPlan",
  ],
};

export async function POST(request) {
  try {
    const body = await request.json();
    const { aiPayload } = body || {};

    if (!aiPayload || !aiPayload.overall) {
      return NextResponse.json(
        { error: "Missing analytics payload." },
        { status: 400 }
      );
    }

    const systemInstruction = `You are an elite Indian competitive exam strategist and mentor (SSC CGL, CDS, Banking).
Analyze the student's deterministic mock test telemetry and behavioral patterns.
Rules:
- Be blunt, specific, and encouraging — never generic ("work hard" or "practice more" is banned).
- Always cite exact numbers, behavior tags (Ego Trap, Second-Guess Loss, Rushed Silly Error), and specific topics from the data.
- Make sure suggestedMinutes across sectionTimeCaps sum up to the test's total durationMinutes (${aiPayload.durationMinutes} minutes).
- Keep every sentence concise so the student can scan the strategy in 30 seconds.`;

    const prompt = `Analyze this mock test telemetry JSON and generate the diagnostic report + exam-hall strategy:\n${JSON.stringify(
      aiPayload
    )}`;

    const result = await generateStructuredJSON({
      prompt,
      systemInstruction,
      responseJsonSchema: diagnosticReportSchema,
    });

    return NextResponse.json({
      report: result.data,
      meta: result.meta,
    });
  } catch (error) {
    console.error("[/api/analyze] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to generate AI analysis." },
      { status: 500 }
    );
  }
}