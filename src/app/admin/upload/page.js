"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { EXAM_CATEGORIES } from "@/data/mockTests";
import AdminTestEditor from "@/components/AdminTestEditor";

const SESSION_KEY = "examai_admin_secret";
const DOUBT_BATCH_SIZE = 10;

export default function AdminUploadPage() {
  const [passkeyInput, setPasskeyInput] = useState("");
  const [adminSecret, setAdminSecret] = useState("");
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [publishedList, setPublishedList] = useState([]);

  // Question Paper input
  const [mode, setMode] = useState("pdf");
  const [file, setFile] = useState(null);
  const [rawText, setRawText] = useState("");

  // Optional Official Answer Key input
  const [keyMode, setKeyMode] = useState("none"); // "none" | "text" | "pdf"
  const [answerKeyText, setAnswerKeyText] = useState("");
  const [answerKeyFile, setAnswerKeyFile] = useState(null);

  // Test metadata
  const [category, setCategory] = useState("SSC");
  const [exam, setExam] = useState("SSC CGL");
  const [title, setTitle] = useState("");
  const [maxQuestions, setMaxQuestions] = useState(100);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [positiveMarks, setPositiveMarks] = useState(2);
  const [negativeMarks, setNegativeMarks] = useState(0.5);

  // Pre-generate shared doubts on publish
  const [pregenDoubts, setPregenDoubts] = useState(true);
  const [publishProgress, setPublishProgress] = useState("");

  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [publishSuccess, setPublishSuccess] = useState("");
  const [parsedTest, setParsedTest] = useState(null);
  const [parseMeta, setParseMeta] = useState(null);

  // Editor modal state (works for both draft preview & published papers)
  const [editingTarget, setEditingTarget] = useState(null); // { mode: "draft" | "published", test }

  async function verifyAndUnlock(secretToCheck) {
    setAuthLoading(true);
    setAuthError("");

    try {
      const res = await fetch("/api/admin/publish", {
        method: "GET",
        headers: { "x-admin-secret": secretToCheck },
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Invalid passkey.");

      setAdminSecret(secretToCheck);
      setPublishedList(json.published || []);
      setIsUnlocked(true);
      sessionStorage.setItem(SESSION_KEY, secretToCheck);
    } catch (err) {
      sessionStorage.removeItem(SESSION_KEY);
      setIsUnlocked(false);
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  }

  useEffect(() => {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (saved) verifyAndUnlock(saved);
  }, []);

  function handleUnlockSubmit(e) {
    e.preventDefault();
    if (!passkeyInput.trim()) return;
    verifyAndUnlock(passkeyInput.trim());
  }

  function handleLock() {
    sessionStorage.removeItem(SESSION_KEY);
    setAdminSecret("");
    setPasskeyInput("");
    setIsUnlocked(false);
    setParsedTest(null);
  }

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
    setPublishSuccess("");
    setParsedTest(null);

    if (mode === "pdf" && !file) {
      setError("Select a question paper PDF first.");
      return;
    }
    if (mode === "text" && rawText.trim().length < 30) {
      setError("Paste at least a few questions to parse.");
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();
      if (mode === "pdf") formData.append("file", file);
      else formData.append("rawText", rawText);

      if (keyMode === "text" && answerKeyText.trim()) {
        formData.append("answerKeyText", answerKeyText);
      } else if (keyMode === "pdf" && answerKeyFile) {
        formData.append("answerKeyFile", answerKeyFile);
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
        headers: { "x-admin-secret": adminSecret },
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

  async function handlePublishGlobally() {
    if (!parsedTest) return;
    setPublishing(true);
    setError("");
    setPublishSuccess("");
    setPublishProgress("Saving test to publishedPyqs.json...");

    try {
      const res = await fetch("/api/admin/publish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-secret": adminSecret,
        },
        body: JSON.stringify({ test: parsedTest }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to publish.");

      setPublishedList(json.published || []);

      let totalCachedRows = 0;
      if (pregenDoubts && parsedTest.questions.length > 0) {
        const total = parsedTest.questions.length;

        for (let i = 0; i < total; i += DOUBT_BATCH_SIZE) {
          const batch = parsedTest.questions.slice(i, i + DOUBT_BATCH_SIZE);
          const doneCount = Math.min(i + batch.length, total);
          setPublishProgress(
            `Pre-generating shared AI doubts in Supabase (${doneCount}/${total} questions)...`
          );

          const doubtRes = await fetch("/api/admin/pregenerate-doubts", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-admin-secret": adminSecret,
            },
            body: JSON.stringify({
              testId: parsedTest.id,
              exam: parsedTest.exam,
              questions: batch,
            }),
          });

          const doubtJson = await doubtRes.json();
          if (!doubtRes.ok) {
            throw new Error(
              `Test published, but doubt pre-generation stopped at Q${i + 1}: ${
                doubtJson.error
              }`
            );
          }

          totalCachedRows += doubtJson.cacheRowsSaved || 0;
        }
      }

      setPublishSuccess(
        pregenDoubts
          ? `Published "${parsedTest.title}" and pre-cached ${totalCachedRows} generalized doubt entries in Supabase!`
          : `Published "${parsedTest.title}" to src/data/publishedPyqs.json!`
      );

      setParsedTest(null);
      setFile(null);
      setRawText("");
      setAnswerKeyText("");
      setAnswerKeyFile(null);
      setTitle("");
    } catch (err) {
      setError(err.message);
    } finally {
      setPublishing(false);
      setPublishProgress("");
    }
  }

  async function handleDeletePublished(id) {
    try {
      const res = await fetch("/api/admin/publish", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "x-admin-secret": adminSecret,
        },
        body: JSON.stringify({ id }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete.");

      setPublishedList(json.published || []);
    } catch (err) {
      setError(err.message);
    }
  }

  if (!isUnlocked) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <form
          onSubmit={handleUnlockSubmit}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-7 max-w-md w-full space-y-5 shadow-xl"
        >
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-400">
              Developer Access Only
            </span>
            <h1 className="text-2xl font-bold mt-1">
              PrepRadar Admin PYQ Studio
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Enter your ADMIN_SECRET passkey from .env.local to upload, edit,
              and publish official PYQ papers.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Developer Passkey
            </label>
            <input
              type="password"
              value={passkeyInput}
              onChange={(e) => setPasskeyInput(e.target.value)}
              placeholder="Enter ADMIN_SECRET"
              className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {authError && (
            <p className="text-xs text-rose-400 font-medium">{authError}</p>
          )}

          <button
            type="submit"
            disabled={authLoading}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 font-bold text-sm cursor-pointer transition"
          >
            {authLoading ? "Verifying..." : "Unlock Admin Studio"}
          </button>

          <div className="text-center">
            <Link
              href="/"
              className="text-xs text-slate-400 hover:text-white underline"
            >
              Return to PrepRadar Home
            </Link>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-block px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider rounded-full bg-indigo-100 text-indigo-700">
              PrepRadar Admin Mode
            </span>
            <h1 className="text-3xl font-bold mt-1">
              Publish &amp; Manage Official PYQ Mocks
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Official keys map directly; missing answers are auto-solved by AI,
              and you can edit any published paper anytime.
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/"
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium hover:bg-slate-100"
            >
              View Student Site
            </Link>
            <button
              onClick={handleLock}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Lock Admin
            </button>
          </div>
        </div>

        {publishSuccess && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
            {publishSuccess}
          </div>
        )}

        <form
          onSubmit={handleParse}
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6"
        >
          {/* Question Paper Input */}
          <div className="space-y-4">
            <div className="flex gap-2 border-b border-slate-100 pb-3">
              <button
                type="button"
                onClick={() => setMode("pdf")}
                className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition ${
                  mode === "pdf"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                Upload Question Paper PDF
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
                Paste Raw Questions
              </button>
            </div>

            {mode === "pdf" ? (
              <div className="border-2 border-dashed border-slate-300 rounded-xl p-5 text-center bg-slate-50/70">
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="block w-full text-sm text-slate-700 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 cursor-pointer"
                />
                {file && (
                  <p className="text-xs font-semibold text-emerald-700 mt-2">
                    Selected: {file.name} (
                    {(file.size / (1024 * 1024)).toFixed(2)} MB)
                  </p>
                )}
              </div>
            ) : (
              <textarea
                rows={6}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste raw PYQ questions here..."
                className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            )}
          </div>

          {/* Optional Official Answer Key Input */}
          <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                  Official Answer Key (Unmatched Qs Auto-Solved by AI)
                </p>
                <p className="text-xs text-emerald-700">
                  Matched questions map in 0 tokens; any missing question is
                  kept and solved automatically by Gemini.
                </p>
              </div>
              <div className="flex gap-1.5 text-xs font-semibold">
                {[
                  { id: "none", label: "AI Solves All" },
                  { id: "text", label: "Paste Key (0 Tokens)" },
                  { id: "pdf", label: "Answer Key PDF" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setKeyMode(opt.id)}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                      keyMode === opt.id
                        ? "bg-emerald-700 text-white"
                        : "bg-white border border-emerald-300 text-emerald-800"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {keyMode === "text" && (
              <textarea
                rows={3}
                value={answerKeyText}
                onChange={(e) => setAnswerKeyText(e.target.value)}
                placeholder="Example: 1-A, 2-C, 3-B, 4-D  OR  1. (B) 2. (A) 3. (D)..."
                className="w-full rounded-xl border border-emerald-300 bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            )}

            {keyMode === "pdf" && (
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) =>
                  setAnswerKeyFile(e.target.files?.[0] || null)
                }
                className="block w-full text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:font-semibold file:bg-emerald-700 file:text-white cursor-pointer"
              />
            )}
          </div>

          {/* Exam Metadata */}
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Official Test Title (Optional)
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
                Max Questions (3–200)
              </label>
              <input
                type="number"
                min={3}
                max={200}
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
                max={300}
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
              ? "Parsing PYQ & Solving Unmatched Questions..."
              : "Parse PYQ & Preview Questions"}
          </button>
        </form>

        {/* Extracted Draft Preview */}
        {parsedTest && (
          <section className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase text-emerald-700">
                    Ready • {parsedTest.questions.length} Questions
                  </span>
                  {parseMeta?.officialKeyTotal > 0 && (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      Official Key: {parseMeta.officialKeyMatches}
                    </span>
                  )}
                  {parseMeta?.aiFallbackSolvedCount > 0 && (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      AI Fallback Solved: {parseMeta.aiFallbackSolvedCount}
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold">{parsedTest.title}</h2>
                <p className="text-xs text-slate-500">
                  {parsedTest.category} • {parsedTest.exam} •{" "}
                  {parsedTest.durationMinutes} mins
                </p>

                <label className="inline-flex items-center gap-2 pt-2 text-xs font-semibold text-indigo-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pregenDoubts}
                    onChange={(e) => setPregenDoubts(e.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  Pre-generate generalized AI Doubts into Supabase shared cache
                  once while publishing
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditingTarget({ mode: "draft", test: parsedTest })
                  }
                  disabled={publishing}
                  className="px-4 py-2.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-sm font-bold cursor-pointer"
                >
                  Edit Questions &amp; Answers
                </button>
                <button
                  onClick={handlePublishGlobally}
                  disabled={publishing}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
                >
                  {publishing
                    ? "Publishing & Caching Doubts..."
                    : "Publish to All Students"}
                </button>
              </div>
            </div>

            {publishProgress && (
              <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold animate-pulse">
                {publishProgress}
              </div>
            )}

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {parsedTest.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                >
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-indigo-700">
                      Q{q.questionNumber || idx + 1} • {q.section} — {q.topic}
                    </span>
                    <div className="flex gap-1.5">
                      {q.answerSource === "official_key" && (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                          Official Key
                        </span>
                      )}
                      {q.answerSource === "ai_fallback" && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                          AI Fallback
                        </span>
                      )}
                      {q.answerSource === "admin_edited" && (
                        <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-semibold">
                          Admin Edited
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
                        {q.difficulty}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm font-medium">{q.question}</p>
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
          </section>
        )}

        {/* Manage Published PYQs (Post-Publish Editing Enabled) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div>
            <h2 className="font-bold text-lg">
              Published Official PYQs ({publishedList.length})
            </h2>
            <p className="text-xs text-slate-500">
              Click <strong>Edit Paper &amp; Answers</strong> on any published
              test to fix wrong answers, edit questions, and refresh cached AI
              doubts.
            </p>
          </div>

          {publishedList.length === 0 ? (
            <p className="text-sm text-slate-500">
              No official PYQs published yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {publishedList.map((t) => (
                <div
                  key={t.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-sm">{t.title}</p>
                    <p className="text-xs text-slate-500">
                      {t.category} • {t.exam} • {t.questions.length} Qs •{" "}
                      {t.durationMinutes} mins
                      {t.updatedAt ? " • Edited" : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingTarget({ mode: "published", test: t })
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold cursor-pointer transition"
                    >
                      Edit Paper &amp; Answers
                    </button>
                    <Link
                      href={`/test/${t.id}`}
                      className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold"
                    >
                      Preview CBT
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeletePublished(t.id)}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Pre-Publish & Post-Publish Editor Modal */}
      {editingTarget && (
        <AdminTestEditor
          initialTest={editingTarget.test}
          mode={editingTarget.mode}
          adminSecret={adminSecret}
          onCancel={() => setEditingTarget(null)}
          onSave={(result) => {
            if (editingTarget.mode === "draft") {
              setParsedTest(result);
              setPublishSuccess("Draft updated! Ready to publish.");
            } else {
              setPublishedList(result.published || []);
              setPublishSuccess(
                `Updated "${result.test.title}"! (${
                  result.changedQuestionIds?.length || 0
                } question(s) modified and shared doubt cache synced.)`
              );
            }
            setEditingTarget(null);
          }}
        />
      )}
    </main>
  );
}