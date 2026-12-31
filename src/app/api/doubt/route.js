import { NextResponse } from "next/server";
import { generateStructuredJSON } from "@/lib/geminiPool";
import { createAdminClient } from "@/lib/supabase/admin";

const doubtSchema = {
  type: "object",
  properties: {
    trapAnalysis: {
      type: "string",
      description:
        "Generalized explanation of why selecting this option is a common trap (or, if skipped/correct, what trap the examiner planted in the distractors).",
    },
    examHallShortcut: {
      type: "string",
      description:
        "The fastest 15-second exam-hall shortcut, elimination trick, or mental math method to solve this.",
    },
    coreConcept: {
      type: "string",
      description:
        "Clear, crisp conceptual explanation in 2 sentences so any student remembers the rule.",
    },
    oneLineTakeaway: {
      type: "string",
      description: "One memorable rule-of-thumb sentence.",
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
      testId,
      questionId,
      exam = "SSC CGL",
      question,
      options,
      correctIndex,
      selectedIndex,
      topic,
    } = body || {};

    if (!question || !Array.isArray(options)) {
      return NextResponse.json(
        { error: "Missing question payload." },
        { status: 400 }
      );
    }

    const selectedOption =
      selectedIndex !== undefined &&
      selectedIndex !== null &&
      Number.isInteger(Number(selectedIndex))
        ? Number(selectedIndex)
        : -1;

    const adminDb = createAdminClient();
    const canUseSharedCache = Boolean(adminDb && testId && questionId);

    // 1. Check shared Supabase doubt_cache first (0 AI tokens!)
    if (canUseSharedCache) {
      const { data: cachedRow } = await adminDb
        .from("doubt_cache")
        .select(
          "trap_analysis, exam_hall_shortcut, core_concept, one_line_takeaway, model"
        )
        .eq("test_id", testId)
        .eq("question_id", questionId)
        .eq("selected_option", selectedOption)
        .maybeSingle();

      if (cachedRow) {
        return NextResponse.json({
          doubt: {
            trapAnalysis: cachedRow.trap_analysis,
            examHallShortcut: cachedRow.exam_hall_shortcut,
            coreConcept: cachedRow.core_concept,
            oneLineTakeaway: cachedRow.one_line_takeaway,
          },
          meta: {
            model: cachedRow.model || "cached",
            cached: true,
            source: "shared_supabase_cache",
          },
        });
      }
    }

    // 2. Cache miss (e.g., older built-in mock or Remedial Sprint): generate once (generalized) & cache for everyone
    const pickedText =
      selectedOption >= 0 && selectedOption <= 3
        ? `${String.fromCharCode(65 + selectedOption)}) ${options[selectedOption]}`
        : "Skipped (Did not attempt)";
    const correctText = `${String.fromCharCode(65 + correctIndex)}) ${
      options[correctIndex]
    }`;

    const systemInstruction = `You are a sharp, friendly ${exam} mentor specializing in trap analysis and exam-hall shortcuts.
Keep the explanation generalized so it helps ANY student who picks this option (do not mention personal timings or individual stats).`;

    const prompt = `Topic: ${topic}
Question: ${question}
Options:
${options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join("\n")}

Official Correct Answer: ${correctText}
Selected Option to Explain: ${pickedText}

Give a generalized trap-aware breakdown for any student who chose "${pickedText}".`;

    const result = await generateStructuredJSON({
      prompt,
      systemInstruction,
      responseJsonSchema: doubtSchema,
      temperature: 0.25,
    });

    // Save into shared doubt_cache so no future student burns tokens on this combo
    if (canUseSharedCache) {
      await adminDb.from("doubt_cache").upsert(
        {
          test_id: testId,
          question_id: questionId,
          selected_option: selectedOption,
          trap_analysis: result.data.trapAnalysis,
          exam_hall_shortcut: result.data.examHallShortcut,
          core_concept: result.data.coreConcept,
          one_line_takeaway: result.data.oneLineTakeaway,
          model: result.meta?.model || "gemini",
        },
        { onConflict: "test_id,question_id,selected_option" }
      );
    }

    return NextResponse.json({
      doubt: result.data,
      meta: {
        ...result.meta,
        cached: false,
        source: "generated_and_cached",
      },
    });
  } catch (error) {
    console.error("[/api/doubt] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to generate AI doubt explanation." },
      { status: 500 }
    );
  }
}