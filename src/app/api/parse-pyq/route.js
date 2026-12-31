import { NextResponse } from "next/server";
import { generateStructuredJSON } from "@/lib/geminiPool";
import { isAdminAuthorized } from "@/lib/adminAuth";
import {
  letterOrIndexToOptionIndex,
  parseAnswerKeyText,
} from "@/lib/answerKeyParser";

export const maxDuration = 300;

const MAX_PDF_BYTES = 20 * 1024 * 1024;
const BATCH_SIZE = 20;
const FALLBACK_SOLVE_BATCH_SIZE = 15;

const answerKeyPdfSchema = {
  type: "object",
  properties: {
    entries: {
      type: "array",
      items: {
        type: "object",
        properties: {
          qNum: { type: "integer" },
          answer: {
            type: "string",
            description:
              "Option letter A, B, C, or D (or 1, 2, 3, 4). Use NONE if dropped or missing.",
          },
        },
        required: ["qNum", "answer"],
      },
    },
  },
  required: ["entries"],
};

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
          questionNumber: {
            type: "integer",
            description: "Original question number printed in the paper.",
          },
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
            description: "Exactly 4 answer choices without A)/B)/C)/D) prefixes.",
          },
          correctIndex: {
            type: "integer",
            minimum: 0,
            maximum: 3,
          },
          explanation: {
            type: "string",
            description: "Short 1-line explanation (or concise topic note).",
          },
        },
        required: [
          "questionNumber",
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

const fallbackSolveSchema = {
  type: "object",
  properties: {
    solved: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          correctIndex: {
            type: "integer",
            minimum: 0,
            maximum: 3,
            description: "Verified 0-based index (0=A, 1=B, 2=C, 3=D).",
          },
          explanation: {
            type: "string",
            description:
              "Crisp 1-2 line verified explanation proving why this option is correct.",
          },
        },
        required: ["id", "correctIndex", "explanation"],
      },
    },
  },
  required: ["solved"],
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
    const answerKeyFile = formData.get("answerKeyFile");
    const answerKeyText = String(formData.get("answerKeyText") || "").trim();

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

    // STEP A: Parse Official Answer Key ONCE
    let answerKeyMap = {};
    let answerKeySource = "ai_solved";

    if (answerKeyText) {
      answerKeyMap = parseAnswerKeyText(answerKeyText);
      if (Object.keys(answerKeyMap).length > 0) {
        answerKeySource = "text_key_zero_tokens";
      }
    } else if (
      answerKeyFile &&
      typeof answerKeyFile !== "string" &&
      answerKeyFile.size > 0
    ) {
      if (answerKeyFile.size > MAX_PDF_BYTES) {
        return NextResponse.json(
          { error: "Answer Key PDF exceeds 20 MB limit." },
          { status: 400 }
        );
      }

      const keyBuf = await answerKeyFile.arrayBuffer();
      const keyBase64 = Buffer.from(keyBuf).toString("base64");

      const keyResult = await generateStructuredJSON({
        contents: [
          {
            inlineData: {
              data: keyBase64,
              mimeType: "application/pdf",
            },
          },
          "Extract every question number and its official answer option letter (A, B, C, or D) from this answer key document. If any question is dropped/missing, output NONE.",
        ],
        systemInstruction:
          "You are a fast OCR answer-key extractor. Map each question number strictly to A, B, C, D (or 1, 2, 3, 4), or NONE if missing. Do not explain anything.",
        responseJsonSchema: answerKeyPdfSchema,
        temperature: 0,
      });

      for (const entry of keyResult.data?.entries || []) {
        const idx = letterOrIndexToOptionIndex(entry.answer);
        if (entry.qNum >= 1 && idx !== undefined) {
          answerKeyMap[entry.qNum] = idx;
        }
      }

      if (Object.keys(answerKeyMap).length > 0) {
        answerKeySource = "pdf_key_mapped";
      }
    }

    const hasOfficialKey = Object.keys(answerKeyMap).length > 0;

    // STEP B: Prepare Question Paper PDF once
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

    const systemInstruction = hasOfficialKey
      ? `You are a fast, accurate Indian competitive exam PYQ digitizer (${exam}).
Extract ALL clean multiple-choice questions strictly within the requested question number range.
Rules:
- NEVER skip a valid 4-option MCQ because of missing answer keys — extract every question in the range.
- Preserve each question's exact printed questionNumber so our server can map the official answer key.
- Every question MUST have exactly 4 distinct options without leading A)/B)/C)/D) letters.
- Skip ONLY questions that strictly require a missing visual diagram/chart to read.
- TOKEN-SAVING MODE: Set correctIndex to 0 as a placeholder and keep explanation to a short topic note (matched questions get the official key automatically, and unmatched ones are solved in a second pass).
- If the paper has no questions left in the requested range, return an empty questions array.`
      : `You are an expert Indian competitive exam PYQ digitizer (${exam}).
Extract ALL clean, self-contained multiple-choice questions strictly within the requested question number range.
Rules:
- Preserve each question's printed questionNumber.
- Every question MUST have exactly 4 distinct options without leading A)/B)/C)/D) letters.
- Skip ONLY questions that strictly require a missing image/diagram.
- Keep explanations crisp (1 short line) and verify correctIndex (0-3) accurately.
- If the paper has no questions left in the requested range, return an empty questions array.`;

    const allQuestions = [];
    const seenTexts = new Set();
    let suggestedTitle = "";
    let lastMeta = null;
    let batchesRun = 0;
    let officialKeyMatches = 0;

    for (let startQ = 1; startQ <= maxQuestions; startQ += BATCH_SIZE) {
      const endQ = Math.min(startQ + BATCH_SIZE - 1, maxQuestions);
      const batchLimit = endQ - startQ + 1;
      batchesRun += 1;

      const batchPrompt = `Extract ALL valid questions #${startQ} to #${endQ} (maximum ${batchLimit} questions) from this ${exam} (${category}) PYQ paper. Do not repeat earlier questions. If fewer than ${startQ} questions exist in the paper, return an empty questions array.`;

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
        temperature: 0.1,
      });

      lastMeta = result.meta;
      if (!suggestedTitle && result.data?.suggestedTitle) {
        suggestedTitle = result.data.suggestedTitle;
      }

      const validBatch = (result.data?.questions || []).filter(
        (q) =>
          q.question &&
          Array.isArray(q.options) &&
          q.options.length === 4
      );

      let addedThisBatch = 0;
      for (const q of validBatch) {
        const normalized = q.question.trim().toLowerCase();
        if (seenTexts.has(normalized)) continue;

        seenTexts.add(normalized);
        const seqNum = allQuestions.length + 1;
        const hasPrintedNum =
          Number.isInteger(Number(q.questionNumber)) &&
          Number(q.questionNumber) > 0;
        const printedNum = hasPrintedNum ? Number(q.questionNumber) : seqNum;

        let finalCorrectIndex =
          Number.isInteger(q.correctIndex) &&
          q.correctIndex >= 0 &&
          q.correctIndex <= 3
            ? q.correctIndex
            : 0;
        let matchedOfficial = false;
        let answerSource = hasOfficialKey ? "unmatched_pending" : "ai_solved";

        if (hasOfficialKey) {
          // Match exact printed question number first so skipped diagrams never shift answers
          if (answerKeyMap[printedNum] !== undefined) {
            finalCorrectIndex = answerKeyMap[printedNum];
            matchedOfficial = true;
            answerSource = "official_key";
            officialKeyMatches += 1;
          } else if (!hasPrintedNum && answerKeyMap[seqNum] !== undefined) {
            finalCorrectIndex = answerKeyMap[seqNum];
            matchedOfficial = true;
            answerSource = "official_key";
            officialKeyMatches += 1;
          }
        }

        allQuestions.push({
          id: `pyq_${seqNum}`,
          questionNumber: printedNum,
          section: q.section || "General",
          topic: q.topic || "General",
          difficulty: ["Easy", "Medium", "Hard"].includes(q.difficulty)
            ? q.difficulty
            : "Medium",
          question: q.question,
          options: q.options,
          correctIndex: finalCorrectIndex,
          explanation: q.explanation || "",
          matchedOfficialKey: matchedOfficial,
          answerSource,
        });

        addedThisBatch += 1;
        if (allQuestions.length >= maxQuestions) break;
      }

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

    // STEP C: AI Fallback Solver ONLY for questions missing from the Official Answer Key
    let aiFallbackSolvedCount = 0;
    if (hasOfficialKey) {
      const unmatchedQuestions = allQuestions.filter(
        (q) => q.answerSource === "unmatched_pending"
      );

      for (
        let i = 0;
        i < unmatchedQuestions.length;
        i += FALLBACK_SOLVE_BATCH_SIZE
      ) {
        const batch = unmatchedQuestions.slice(
          i,
          i + FALLBACK_SOLVE_BATCH_SIZE
        );

        const solvePayload = batch.map((q) => ({
          id: q.id,
          section: q.section,
          topic: q.topic,
          question: q.question,
          options: q.options,
        }));

        try {
          const solveRes = await generateStructuredJSON({
            prompt: `These ${exam} questions were missing from the official answer key. Carefully solve/verify each question and return the exact correctIndex (0=A, 1=B, 2=C, 3=D) and a concise verified explanation:\n${JSON.stringify(
              solvePayload
            )}`,
            systemInstruction: `You are an elite ${exam} subject-matter expert.
Verify every math calculation, grammar rule, historical date, constitutional article, and scientific fact carefully before choosing correctIndex (0-3).
Never guess blindly — work out the exact answer internally and output the verified option index.`,
            responseJsonSchema: fallbackSolveSchema,
            temperature: 0.1,
          });

          lastMeta = solveRes.meta;

          const solvedMap = new Map();
          for (const item of solveRes.data?.solved || []) {
            if (
              item.id &&
              Number.isInteger(item.correctIndex) &&
              item.correctIndex >= 0 &&
              item.correctIndex <= 3
            ) {
              solvedMap.set(item.id, item);
            }
          }

          for (const q of batch) {
            const solvedItem = solvedMap.get(q.id);
            if (solvedItem) {
              q.correctIndex = solvedItem.correctIndex;
              q.explanation = solvedItem.explanation || q.explanation;
              q.answerSource = "ai_fallback";
              aiFallbackSolvedCount += 1;
            } else {
              q.answerSource = "needs_manual_check";
            }
          }
        } catch (solveErr) {
          console.warn(
            "[parse-pyq] AI fallback batch failed, keeping questions for manual admin check:",
            solveErr?.message
          );
          for (const q of batch) {
            q.answerSource = "needs_manual_check";
          }
        }
      }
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
        answerKeySource,
        officialKeyTotal: Object.keys(answerKeyMap).length,
        officialKeyMatches,
        aiFallbackSolvedCount,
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