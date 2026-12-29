"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EXAM_CATEGORIES } from "@/data/mockTests";
import { saveCustomTest } from "@/lib/testStore";

export default function UploadPyqPage() {
  const router = useRouter();

  const [mode, setMode] = useState("pdf"); // "pdf" | "text"
  const [file, setFile] = useState(null);
  const [rawText, setRawText] = useState("");

  const [category, setCategory] = useState("SSC");
  const [exam, setExam] = useState("SSC CGL");
  const [title, setTitle] = useState("");
  const [maxQuestions, setMaxQuestions] = useState(10);
  const [durationMinutes, setDurationMinutes] = useState(12);
  const [positiveMarks, setPositiveMarks] = useState(2);
  const [negativeMarks, setNegativeMarks] = useState(0.5);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [parsedTest, setParsedTest] = useState(null);
  const [parseMeta, setParseMeta] = useState(null);

  function handleCategoryChange(newCatId) {
    setCategory(newCatId);
    const preset = EXAM_CATEGORIES.find((c) => c.id === newCatId);
    if (preset) {
      setExam(preset.defaultExam);
      setPositiveMarks(preset.positiveMarks);
      setNegativeMarks(preset.negativeMarks);
    }
  }

  async function handleParse(e) {
    e.preventDefault();
    setError("");
    setParsedTest(null);

    if (mode === "pdf" && !file) {
      setError("Select a PDF file first.");
      return;
    }
    if (mode === "text" && rawText.trim().length < 30) {
      setError("Paste at least a few questions to parse.");
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();
      if (mode === "pdf") {
        formData.append("file", file);
      } else {
        formData.append("rawText", rawText);
      }
      formData.append("category", category);
      formData.append("exam", exam);
      formData.append("title", title);
      formData.append("maxQuestions", String(maxQuestions));
      formData.append("durationMinutes", String(durationMinutes));
      formData.append("positiveMarks", String(positiveMarks));
      formData.append("negativeMarks", String(negativeMarks));

      const res = await fetch("/api/parse-pyq", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Parsing failed.");

      setParsedTest(json.test);
      setParseMeta(json.meta);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSaveAndStart() {
    if (!parsedTest) return;
    saveCustomTest(parsedTest);
    router.push(`/test/${parsedTest.id}`);
  }

  function handleSaveOnly() {
    if (!parsedTest) return;
    saveCustomTest(parsedTest);
    router.push("/");
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              AI PYQ Digitizer
            </span>
            <h1 className="text-3xl font-bold mt-0.5">
              Turn Any PYQ PDF Into a Live CBT Mock
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Upload a previous year paper PDF or paste questions — Gemini extracts
              MCQs, tags topics &amp; difficulty, and verifies the answer key.
            </p>
          </div>
          <Link
            href="/"
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium hover:bg-slate-100"
          >
            ← Back to Catalog
          </Link>
        </div>

        {/* Upload Form */}
        <form
          onSubmit={handleParse}
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6"
        >
          {/* Input Mode Switcher */}
          <div className="flex gap-2 border-b border-slate-100 pb-4">
            <button
              type="button"
              onClick={() => setMode("pdf")}
              className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition ${
                mode === "pdf"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              Upload PYQ PDF
            </button>
            <button
              type="button"
              onClick={() => setMode("text")}
              className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition ${
                mode === "text"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              Paste Raw Text
            </button>
          </div>

          {/* File or Text Area */}
          {mode === "pdf" ? (
            <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center bg-slate-50/70">
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-slate-700 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 cursor-pointer"
              />
              <p className="text-xs text-slate-500 mt-3">
                Supports SSC, CDS, Banking &amp; Railway PYQ PDFs up to 10 MB
                (tip: 2–10 page question sets parse fastest and most accurately).
              </p>
              {file && (
                <p className="text-xs font-semibold text-emerald-700 mt-2">
                  Selected: {file.name} ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                </p>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-2">
                Paste Previous Year Questions
              </label>
              <textarea
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste raw MCQs copied from any PDF, website, or Telegram channel..."
                className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          )}

          {/* Exam Metadata Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Exam Category
              </label>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {EXAM_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Exam Name
              </label>
              <input
                type="text"
                value={exam}
                onChange={(e) => setExam(e.target.value)}
                placeholder="e.g. SSC CGL 2024"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Custom Test Title (Optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Auto-named from PDF if blank"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Max Questions to Extract (3–25)
              </label>
              <input
                type="number"
                min={3}
                max={25}
                value={maxQuestions}
                onChange={(e) => setMaxQuestions(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Duration (Minutes)
              </label>
              <input
                type="number"
                min={1}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  +Marks
                </label>
                <input
                  type="number"
                  step="0.25"
                  value={positiveMarks}
                  onChange={(e) => setPositiveMarks(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  -Negative
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={negativeMarks}
                  onChange={(e) => setNegativeMarks(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              <strong>Error:</strong> {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-sm cursor-pointer transition"
          >
            {loading
              ? "Reading PYQ & Extracting Structured Questions..."
              : "Parse PYQ With Gemini AI"}
          </button>
        </form>

        {/* Extracted Preview Card */}
        {parsedTest && (
          <section className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-bold uppercase text-emerald-700">
                  Successfully Extracted {parsedTest.questions.length} Questions
                </span>
                <h2 className="text-xl font-bold mt-0.5">{parsedTest.title}</h2>
                <p className="text-xs text-slate-500 mt-1">
                  {parsedTest.exam} • {parsedTest.durationMinutes} mins • +
                  {parsedTest.positiveMarks}/-{parsedTest.negativeMarks} • Sections:{" "}
                  {parsedTest.sections.join(", ")}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleSaveOnly}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold cursor-pointer"
                >
                  Save to Catalog
                </button>
                <button
                  onClick={handleSaveAndStart}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
                >
                  Save &amp; Start CBT Mock →
                </button>
              </div>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {parsedTest.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-indigo-700">
                      Q{idx + 1} • {q.section} — {q.topic}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                      {q.difficulty}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-900">{q.question}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {q.options.map((opt, oIdx) => (
                      <div
                        key={oIdx}
                        className={`px-2.5 py-1.5 rounded-lg border ${
                          oIdx === q.correctIndex
                            ? "border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        {String.fromCharCode(65 + oIdx)}. {opt}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {parseMeta && (
              <p className="text-[11px] text-slate-400 text-right">
                Parsed by {parseMeta.model} • Key slot #{parseMeta.keySlotUsed} of{" "}
                {parseMeta.totalKeysConfigured}
              </p>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
