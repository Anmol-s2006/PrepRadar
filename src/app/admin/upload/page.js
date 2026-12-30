"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { EXAM_CATEGORIES } from "@/data/mockTests";

const SESSION_KEY = "examai_admin_secret";

export default function AdminUploadPage() {
  // Auth state
  const [passkeyInput, setPasskeyInput] = useState("");
  const [adminSecret, setAdminSecret] = useState("");
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [publishedList, setPublishedList] = useState([]);

  // Parser form state
  const [mode, setMode] = useState("pdf");
  const [file, setFile] = useState(null);
  const [rawText, setRawText] = useState("");
  const [category, setCategory] = useState("SSC");
  const [exam, setExam] = useState("SSC CGL");
  const [title, setTitle] = useState("");
  const [maxQuestions, setMaxQuestions] = useState(100);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [positiveMarks, setPositiveMarks] = useState(2);
  const [negativeMarks, setNegativeMarks] = useState(0.5);

  // Result & publish state
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [publishSuccess, setPublishSuccess] = useState("");
  const [parsedTest, setParsedTest] = useState(null);
  const [parseMeta, setParseMeta] = useState(null);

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
    if (saved) {
      verifyAndUnlock(saved);
    }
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
      if (mode === "pdf") formData.append("file", file);
      else formData.append("rawText", rawText);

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
      setPublishSuccess(
        `Published "${parsedTest.title}" to Supabase PostgreSQL! It is now live for all students immediately.`
      );
      setParsedTest(null);
      setFile(null);
      setRawText("");
      setTitle("");
    } catch (err) {
      setError(err.message);
    } finally {
      setPublishing(false);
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

  // Locked Gate Screen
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
            <h1 className="text-2xl font-bold mt-1">ExamAI Admin PYQ Studio</h1>
            <p className="text-xs text-slate-400 mt-1">
              Enter your ADMIN_SECRET passkey from .env.local to upload and
              publish official PYQ mock tests.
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
              Return to Student Catalog
            </Link>
          </div>
        </form>
      </main>
    );
  }

  // Unlocked Developer Studio
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-block px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider rounded-full bg-indigo-100 text-indigo-700">
              Developer Admin Mode
            </span>
            <h1 className="text-3xl font-bold mt-1">
              Publish Official PYQ Mock Tests
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Papers published here are written to Supabase PostgreSQL
              and become available to all students immediately.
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

        {/* Parser Form */}
        <form
          onSubmit={handleParse}
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6"
        >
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

          {mode === "pdf" ? (
            <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center bg-slate-50/70">
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-slate-700 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 cursor-pointer"
              />
              {file && (
                <p className="text-xs font-semibold text-emerald-700 mt-2">
                  Selected: {file.name} ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                </p>
              )}
            </div>
          ) : (
            <textarea
              rows={7}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste raw PYQ questions here..."
              className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          )}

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
              ? "Parsing PYQ With Gemini AI..."
              : "Parse PYQ & Preview Questions"}
          </button>
        </form>

        {/* Extracted Preview & Publish Button */}
        {parsedTest && (
          <section className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-bold uppercase text-emerald-700">
                  Ready to Publish • {parsedTest.questions.length} Questions
                </span>
                <h2 className="text-xl font-bold mt-0.5">{parsedTest.title}</h2>
                <p className="text-xs text-slate-500 mt-1">
                  {parsedTest.category} • {parsedTest.exam} •{" "}
                  {parsedTest.durationMinutes} mins
                </p>
              </div>

              <button
                onClick={handlePublishGlobally}
                disabled={publishing}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
              >
                {publishing ? "Publishing..." : "Publish to All Students"}
              </button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {parsedTest.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                >
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-indigo-700">
                      Q{idx + 1} • {q.section} — {q.topic}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                      {q.difficulty}
                    </span>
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

            {parseMeta && (
              <p className="text-[11px] text-slate-400 text-right">
                Parsed by {parseMeta.model} • Key slot #{parseMeta.keySlotUsed}
              </p>
            )}
          </section>
        )}

        {/* Manage Already-Published PYQs */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="font-bold text-lg">
            Published Official PYQs ({publishedList.length})
          </h2>

          {publishedList.length === 0 ? (
            <p className="text-sm text-slate-500">
              No official PYQs published yet. Parse a paper above and click{" "}
              <strong>Publish to All Students</strong>.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {publishedList.map((t) => (
                <div
                  key={t.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-sm">{t.title}</p>
                    <p className="text-xs text-slate-500">
                      {t.category} • {t.exam} • {t.questions.length} Qs •{" "}
                      {t.durationMinutes} mins
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/test/${t.id}`}
                      className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold"
                    >
                      Preview CBT
                    </Link>
                    <button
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
    </main>
  );
}