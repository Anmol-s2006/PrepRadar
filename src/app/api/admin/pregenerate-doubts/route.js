import { NextResponse } from "next/server";
import { generateStructuredJSON } from "@/lib/geminiPool";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 120;

const batchDoubtSchema = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          questionId: { type: "string" },
          examHallShortcut: {
            type: "string",
            description:
              "Fastest 15-second exam-hall shortcut, elimination trick, or mental math method.",
          },
          coreConcept: {
            type: "string",
            description: "Crisp 2-sentence conceptual explanation of the rule.",
          },
          oneLineTakeaway: {
            type: "string",
            description: "One memorable lock-in rule-of-thumb sentence.",
          },
          skippedTrap: {
            type: "string",
            description:
              "Generalized 1-2 line guidance on why students hesitate/skip this question and how to spot the entry point quickly.",
          },
          optionTraps: {
            type: "array",
            items: { type: "string" },
            description:
              "Exactly 4 short generalized explanations (index 0=A, 1=B, 2=C, 3=D). For wrong options, explain the exact trap/mistake that leads to that distractor. For the correct option, explain what trap the student avoided and why it is right.",
          },
        },
        required: [
          "questionId",
          "examHallShortcut",
          "coreConcept",
          "oneLineTakeaway",
          "skippedTrap",
          "optionTraps",
        ],
      },
    },
  },
  required: ["items"],
};

export async function POST(request) {
  try {
    if (!isAdminAuthorized(request)) {
      return NextResponse.json(
        { error: "Unauthorized. Developer passkey required." },
        { status: 401 }
      );
    }

    const adminDb = createAdminClient();
    if (!adminDb) {
      return NextResponse.json(
        {
          error:
            "Missing SUPABASE_SERVICE_ROLE_KEY in .env.local. Add it and restart the server to cache shared doubts.",
        },
        { status: 500 }
      );
    }

    const { testId, exam = "SSC CGL", questions = [] } = await request.json();

    if (!testId || !Array.isArray(questions) || questions.length === 0) {
      return NextResponse.json(
        { error: "Missing testId or questions batch." },
        { status: 400 }
      );
    }

    const compactBatch = questions.map((q) => ({
      questionId: q.id,
      topic: q.topic,
      question: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      correctOption: `${String.fromCharCode(65 + q.correctIndex)}) ${
        q.options[q.correctIndex]
      }`,
    }));

    const systemInstruction = `You are a sharp ${exam} mentor creating a shared, generalized Trap-Aware Doubt Bank for all students.
Rules:
- Keep every explanation generalized so it applies to ANY student (never mention specific times like "you spent 42 seconds").
- Treat the provided correctIndex as the 100% official answer key.
- For each question, optionTraps MUST have exactly 4 items matching option index 0 (A), 1 (B), 2 (C), and 3 (D).
- Keep each text concise (1-2 crisp sentences) so students can scan it in 10 seconds.`;

    const prompt = `Generate generalized trap-aware doubt explanations for these ${compactBatch.length} ${exam} questions:\n${JSON.stringify(
      compactBatch
    )}`;

    const result = await generateStructuredJSON({
      prompt,
      systemInstruction,
      responseJsonSchema: batchDoubtSchema,
      temperature: 0.25,
    });

    const rowsToUpsert = [];
    const modelName = result.meta?.model || "gemini";

    for (const item of result.data?.items || []) {
      if (
        !item.questionId ||
        !Array.isArray(item.optionTraps) ||
        item.optionTraps.length !== 4
      ) {
        continue;
      }

      // Row for Skipped (-1)
      rowsToUpsert.push({
        test_id: testId,
        question_id: item.questionId,
        selected_option: -1,
        trap_analysis: item.skippedTrap,
        exam_hall_shortcut: item.examHallShortcut,
        core_concept: item.coreConcept,
        one_line_takeaway: item.oneLineTakeaway,
        model: modelName,
      });

      // Rows for Options A (0), B (1), C (2), D (3)
      for (let optIdx = 0; optIdx < 4; optIdx++) {
        rowsToUpsert.push({
          test_id: testId,
          question_id: item.questionId,
          selected_option: optIdx,
          trap_analysis: item.optionTraps[optIdx],
          exam_hall_shortcut: item.examHallShortcut,
          core_concept: item.coreConcept,
          one_line_takeaway: item.oneLineTakeaway,
          model: modelName,
        });
      }
    }

    if (rowsToUpsert.length > 0) {
      const { error: upsertError } = await adminDb
        .from("doubt_cache")
        .upsert(rowsToUpsert, {
          onConflict: "test_id,question_id,selected_option",
        });

      if (upsertError) {
        throw new Error(upsertError.message);
      }
    }

    return NextResponse.json({
      ok: true,
      questionsProcessed: compactBatch.length,
      cacheRowsSaved: rowsToUpsert.length,
      meta: result.meta,
    });
  } catch (error) {
    console.error("[/api/admin/pregenerate-doubts] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to pre-generate shared doubts." },
      { status: 500 }
    );
  }
}