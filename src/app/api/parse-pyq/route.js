import { NextResponse } from "next/server";
import { generateStructuredJSON } from "@/lib/geminiPool";
import { isAdminAuthorized } from "@/lib/adminAuth";

import { NextResponse } from "next/server";
import { generateStructuredJSON } from "@/lib/geminiPool";

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB safety cap for inline upload

const pyqParseSchema = {
  type: "object",
  properties: {
    suggestedTitle: {
      type: "string",
      description: "Clean exam title derived from the paper (e.g., SSC CGL 2024 Tier-1 Shift 1 PYQ).",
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
            description: "Specific micro-topic (e.g., Trigonometry, Constitutional Writs, Syllogism).",
          },
          difficulty: {
            type: "string",
            enum: ["Easy", "Medium", "Hard"],
          },
          question: {
            type: "string",
            description: "Full clean question text without the question number prefix.",
          },
          options: {
            type: "array",
            items: { type: "string" },
            description: "Exactly 4 answer choices without A)/B)/C)/D) prefixes.",
          },
          correctIndex: {
            type: "integer",
            minimum: 0,
            maximum: 3,
            description:
              "0-based index of the verified correct option. Use the paper's answer key if present; otherwise solve and verify it accurately.",
          },
          explanation: {
            type: "string",
            description: "Concise 1-2 line solution explaining the correct answer.",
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
    const formData = await request.formData();

    const file = formData.get("file");
    const rawText = String(formData.get("rawText") || "").trim();
    const category = String(formData.get("category") || "SSC");
    const exam = String(formData.get("exam") || "SSC CGL").trim();
    const customTitle = String(formData.get("title") || "").trim();
    const durationMinutes = Math.max(
      1,
      Math.min(180, Number(formData.get("durationMinutes")) || 15)
    );
    const positiveMarks = Number(formData.get("positiveMarks")) || 2;
    const negativeMarks = Math.max(0, Number(formData.get("negativeMarks")) || 0.5);
    const maxQuestions = Math.max(
      3,
      Math.min(25, Number(formData.get("maxQuestions")) || 10)
    );

    const hasFile = file && typeof file !== "string" && file.size > 0;

    if (!hasFile && !rawText) {
      return NextResponse.json(
        { error: "Please upload a PDF file or paste PYQ text to parse." },
        { status: 400 }
      );
    }

    const systemInstruction = `You are an expert Indian competitive exam PYQ digitizer (${exam}).
Extract clean, self-contained multiple-choice questions from the provided Previous Year Question paper.
Strict rules:
- Extract up to ${maxQuestions} high-quality MCQ questions that have exactly 4 distinct options.
- Skip questions that depend on missing diagrams/charts that cannot be answered from text alone.
- Strip leading option letters like "A.", "(a)", "1)" from the option strings.
- Tag every question with an accurate section, micro-topic, difficulty (Easy/Medium/Hard), verified correctIndex (0-3), and concise explanation.
- Double-check calculations and factual accuracy before setting correctIndex.`;

    const instructionText = `Parse this ${exam} (${category}) PYQ material into up to ${maxQuestions} structured CBT mock test questions.`;

    let contents;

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
              "PDF exceeds 10 MB limit. Split the PDF into fewer pages or use the Paste Text tab.",
          },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const base64Data = Buffer.from(arrayBuffer).toString("base64");

      contents = [
        {
          inlineData: {
            data: base64Data,
            mimeType: "application/pdf",
          },
        },
        instructionText,
      ];
    } else {
      contents = `${instructionText}\n\nRAW PYQ TEXT:\n${rawText.slice(0, 35000)}`;
    }

    const result = await generateStructuredJSON({
      contents,
      systemInstruction,
      responseJsonSchema: pyqParseSchema,
      temperature: 0.2,
    });

    const cleanedQuestions = (result.data.questions || [])
      .filter(
        (q) =>
          q.question &&
          Array.isArray(q.options) &&
          q.options.length === 4 &&
          Number.isInteger(q.correctIndex) &&
          q.correctIndex >= 0 &&
          q.correctIndex <= 3
      )
      .slice(0, maxQuestions)
      .map((q, idx) => ({
        ...q,
        id: `pyq_${idx + 1}`,
      }));

    if (cleanedQuestions.length === 0) {
      return NextResponse.json(
        {
          error:
            "Could not extract valid 4-option MCQs from this input. Try a clearer PDF page or paste the questions as text.",
        },
        { status: 422 }
      );
    }

    const uniqueSections = [...new Set(cleanedQuestions.map((q) => q.section))];

    const parsedTest = {
      id: `pyq-${Date.now()}`,
      category,
      testType: "AI PYQ",
      isPyqParsed: true,
      title: customTitle || result.data.suggestedTitle || `${exam} Parsed PYQ Mock`,
      exam,
      durationMinutes,
      positiveMarks,
      negativeMarks,
      sections: uniqueSections,
      questions: cleanedQuestions,
      createdAt: new Date().toISOString(),
    };

    return NextResponse.json({
      test: parsedTest,
      meta: result.meta,
    });
  } catch (error) {
    console.error("[/api/parse-pyq] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to parse PYQ paper." },
      { status: 500 }
    );
  }
}