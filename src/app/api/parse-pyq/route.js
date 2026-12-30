import { NextResponse } from "next/server";
import { generateStructuredJSON } from "@/lib/geminiPool";
import { isAdminAuthorized } from "@/lib/adminAuth";

export const maxDuration = 300; // Allow up to 5 mins for large 100-200 Q papers

const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB cap for inline Gemini PDF
const BATCH_SIZE = 25;

const pyqParseSchema = {
  type: "object",
  properties: {
    suggestedTitle: {
      type: "string",
      description:
        "Clean exam title derived from the paper (e.g., SSC CGL 2024 Tier-1 Shift 1 PYQ).",
    },
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          section: {
            type: "string",
            description:
              "Standard exam section name (e.g., Quantitative Aptitude, Reasoning, General Awareness, English).",
          },
          topic: {
            type: "string",
            description:
              "Specific micro-topic (e.g., Trigonometry, Constitutional Writs, Syllogism).",
          },
          difficulty: {
            type: "string",
            enum: ["Easy", "Medium", "Hard"],
          },
          question: {
            type: "string",
            description:
              "Full clean question text without the question number prefix.",
          },
          options: {
            type: "array",
            items: { type: "string" },
            description:
              "Exactly 4 answer choices without A)/B)/C)/D) prefixes.",
          },
          correctIndex: {
            type: "integer",
            minimum: 0,
            maximum: 3,
            description:
              "0-based index of the verified correct option. Use the paper's answer key if present; otherwise solve accurately.",
          },
          explanation: {
            type: "string",
            description: "Concise 1-line solution explaining the correct answer.",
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
  required: ["suggestedTitle", "questions"],
};

export async function POST(request) {
  try {
    if (!isAdminAuthorized(request)) {
      return NextResponse.json(
        { error: "Unauthorized. Developer passkey required." },
        { status: 401 }
      );
    }

    const formData = await request.formData();

    const file = formData.get("file");
    const rawText = String(formData.get("rawText") || "").trim();
    const category = String(formData.get("category") || "SSC");
    const exam = String(formData.get("exam") || "SSC CGL").trim();
    const customTitle = String(formData.get("title") || "").trim();
    const durationMinutes = Math.max(
      1,
      Math.min(300, Number(formData.get("durationMinutes")) || 60)
    );
    const positiveMarks = Number(formData.get("positiveMarks")) || 2;
    const negativeMarks = Math.max(
      0,
      Number(formData.get("negativeMarks")) || 0.5
    );
    const maxQuestions = Math.max(
      3,
      Math.min(200, Number(formData.get("maxQuestions")) || 25)
    );

    const hasFile = file && typeof file !== "string" && file.size > 0;

    if (!hasFile && !rawText) {
      return NextResponse.json(
        { error: "Please upload a PDF file or paste PYQ text to parse." },
        { status: 400 }
      );
    }

    // Prepare file base64 ONCE so every batch can reuse it cleanly
    let base64Pdf = null;
    if (hasFile) {
      const fileName = (file.name || "").toLowerCase();
      const isPdf =
        file.type === "application/pdf" || fileName.endsWith(".pdf");

      if (!isPdf) {
        return NextResponse.json(
          { error: "Only PDF files (.pdf) are supported in upload mode." },
          { status: 400 }
        );
      }

      if (file.size > MAX_PDF_BYTES) {
        return NextResponse.json(
          {
            error:
              "PDF exceeds 20 MB limit. Compress the PDF or split it into two parts.",
          },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      base64Pdf = Buffer.from(arrayBuffer).toString("base64");
    }

    const clippedText = rawText.slice(0, 150000);

    const systemInstruction = `You are an expert Indian competitive exam PYQ digitizer (${exam}).
Extract clean, self-contained multiple-choice questions strictly within the requested question number range.
Rules:
- Every question MUST have exactly 4 distinct options without leading A)/B)/C)/D) letters.
- Skip questions that cannot be answered without a missing image/diagram.
- Keep explanations crisp (1 short line) so output stays compact and accurate.
- Double-check calculations and factual accuracy before setting correctIndex (0-3).
- If the paper has no questions left in the requested range, return an empty questions array.`;

    const allQuestions = [];
    const seenTexts = new Set();
    let suggestedTitle = "";
    let lastMeta = null;
    let batchesRun = 0;

    for (let startQ = 1; startQ <= maxQuestions; startQ += BATCH_SIZE) {
      const endQ = Math.min(startQ + BATCH_SIZE - 1, maxQuestions);
      const batchLimit = endQ - startQ + 1;
      batchesRun += 1;

      const batchPrompt = `Extract ONLY questions #${startQ} to #${endQ} (maximum ${batchLimit} questions) from this ${exam} (${category}) PYQ paper. Do not repeat earlier questions. If fewer than ${startQ} questions exist in the paper, return an empty questions array.`;

      const contents = base64Pdf
        ? [
            {
              inlineData: {
                data: base64Pdf,
                mimeType: "application/pdf",
              },
            },
            batchPrompt,
          ]
        : `${batchPrompt}\n\nRAW PYQ TEXT:\n${clippedText}`;

      const result = await generateStructuredJSON({
        contents,
        systemInstruction,
        responseJsonSchema: pyqParseSchema,
        temperature: 0.2,
      });

      lastMeta = result.meta;
      if (!suggestedTitle && result.data?.suggestedTitle) {
        suggestedTitle = result.data.suggestedTitle;
      }

      const validBatch = (result.data?.questions || []).filter(
        (q) =>
          q.question &&
          Array.isArray(q.options) &&
          q.options.length === 4 &&
          Number.isInteger(q.correctIndex) &&
          q.correctIndex >= 0 &&
          q.correctIndex <= 3
      );

      let addedThisBatch = 0;
      for (const q of validBatch) {
        const normalized = q.question.trim().toLowerCase();
        if (seenTexts.has(normalized)) continue;

        seenTexts.add(normalized);
        allQuestions.push({
          ...q,
          id: `pyq_${allQuestions.length + 1}`,
        });
        addedThisBatch += 1;

        if (allQuestions.length >= maxQuestions) break;
      }

      // Stop early once we reach the end of the paper
      if (addedThisBatch === 0 || allQuestions.length >= maxQuestions) {
        break;
      }
    }

    if (allQuestions.length === 0) {
      return NextResponse.json(
        {
          error:
            "Could not extract valid 4-option MCQs from this input. Try a clearer PDF or paste the text.",
        },
        { status: 422 }
      );
    }

    const uniqueSections = [...new Set(allQuestions.map((q) => q.section))];

    const parsedTest = {
      id: `pyq-${Date.now()}`,
      category,
      testType: "AI PYQ",
      isPyqParsed: true,
      title: customTitle || suggestedTitle || `${exam} Parsed PYQ Mock`,
      exam,
      durationMinutes,
      positiveMarks,
      negativeMarks,
      sections: uniqueSections,
      questions: allQuestions,
      createdAt: new Date().toISOString(),
    };

    return NextResponse.json({
      test: parsedTest,
      meta: {
        ...(lastMeta || {}),
        batchesRun,
      },
    });
  } catch (error) {
    console.error("[/api/parse-pyq] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to parse PYQ paper." },
      { status: 500 }
    );
  }
}