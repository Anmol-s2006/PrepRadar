"use client";

import { useMemo, useState } from "react";
import { EXAM_CATEGORIES } from "@/data/mockTests";

function getSourceBadge(q) {
  if (q.answerSource === "admin_edited") {
    return {
      label: "Admin Edited",
      cls: "bg-indigo-100 text-indigo-800",
    };
  }
  if (q.answerSource === "official_key" || q.matchedOfficialKey) {
    return {
      label: "Official Key",
      cls: "bg-emerald-100 text-emerald-800",
    };
  }
  if (q.answerSource === "ai_fallback") {
    return {
      label: "AI Fallback Solved",
      cls: "bg-amber-100 text-amber-800",
    };
  }
  if (q.answerSource === "needs_manual_check") {
    return {
      label: "Check Answer!",
      cls: "bg-rose-100 text-rose-800",
    };
  }
  return {
    label: "AI Solved",
    cls: "bg-slate-200 text-slate-700",
  };
}

export default function AdminTestEditor({
  initialTest,
  mode = "published", // "published" | "draft"
  adminSecret,
  onSave,
  onCancel,
}) {
  const [draft, setDraft] = useState(() =>
    JSON.parse(JSON.stringify(initialTest))
  );
  const [filter, setFilter] = useState("ALL"); // "ALL" | "AI_REVIEW"
  const [search, setSearch] = useState("");
  const [recacheEdited, setRecacheEdited] = useState(true);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const aiReviewCount = useMemo(() => {
    return (draft.questions || []).filter(
      (q) =>
        q.answerSource === "ai_fallback" ||
        q.answerSource === "needs_manual_check"
    ).length;
  }, [draft.questions]);

  const visibleQuestions = useMemo(() => {
    return (draft.questions || [])
      .map((q, idx) => ({ q, idx }))
      .filter(({ q, idx }) => {
        if (
          filter === "AI_REVIEW" &&
          q.answerSource !== "ai_fallback" &&
          q.answerSource !== "needs_manual_check"
        ) {
          return false;
        }
        const term = search.trim().toLowerCase();
        if (!term) return true;
        return (
          String(q.questionNumber || idx + 1).includes(term) ||
          (q.question || "").toLowerCase().includes(term) ||
          (q.topic || "").toLowerCase().includes(term) ||
          (q.section || "").toLowerCase().includes(term)
        );
      });
  }, [draft.questions, filter, search]);

  function updateField(field, value) {
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  function updateQuestion(qIndex, patch) {
    setDraft((prev) => {
      const nextQuestions = [...prev.questions];
      nextQuestions[qIndex] = {
        ...nextQuestions[qIndex],
        ...patch,
      };
      return { ...prev, questions: nextQuestions };
    });
  }

  function updateOption(qIndex, optIdx, value) {
    setDraft((prev) => {
      const nextQuestions = [...prev.questions];
      const nextOpts = [...nextQuestions[qIndex].options];
      nextOpts[optIdx] = value;
      nextQuestions[qIndex] = {
        ...nextQuestions[qIndex],
        options: nextOpts,
      };
      return { ...prev, questions: nextQuestions };
    });
  }

  function handleDeleteQuestion(qIndex) {
    if (draft.questions.length <= 1) {
      setError("A test must have at least 1 question.");
      return;
    }
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== qIndex),
    }));
  }

  async function handleSaveClick() {
    setError("");
    setSaving(true);

    try {
      const cleanedTest = {
        ...draft,
        durationMinutes: Math.max(1, Number(draft.durationMinutes) || 10),
        positiveMarks: Number(draft.positiveMarks) || 1,
        negativeMarks: Math.max(0, Number(draft.negativeMarks) || 0),
        sections: [
          ...new Set(draft.questions.map((q) => q.section || "General")),
        ],
      };

      if (mode === "draft") {
        onSave(cleanedTest);
        setSaving(false);
        return;
      }

      setProgress("Saving updates to publishedPyqs.json...");
      const res = await fetch("/api/admin/publish", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-admin-secret": adminSecret,
        },
        body: JSON.stringify({ test: cleanedTest }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update paper.");

      // Optionally re-generate shared Supabase doubt_cache ONLY for modified questions
      const changedIds = json.changedQuestionIds || [];
      if (recacheEdited && changedIds.length > 0) {
        const changedQs = cleanedTest.questions.filter((q) =>
          changedIds.includes(q.id)
        );

        for (let i = 0; i < changedQs.length; i += 10) {
          const batch = changedQs.slice(i, i + 10);
          setProgress(
            `Refreshing shared AI doubts for edited questions (${Math.min(
              i + batch.length,
              changedQs.length
            )}/${changedQs.length})...`
          );

          await fetch("/api/admin/pregenerate-doubts", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-admin-secret": adminSecret,
            },
            body: JSON.stringify({
              testId: cleanedTest.id,
              exam: cleanedTest.exam,
              questions: batch,
            }),
          });
        }
      }

      onSave(json);
    } catch (err) {
      setError(err.message || "Failed to save changes.");
    } finally {
      setSaving(false);
      setProgress("");
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Sticky Top Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
              {mode === "published"
                ? "Post-Publish Paper & Answer Editor"
                : "Pre-Publish Draft Editor"}
            </span>
            <h2 className="text-lg font-bold leading-snug">
              {draft.title || "Untitled Test"} ({draft.questions.length} Qs)
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveClick}
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {saving
                ? "Saving..."
                : mode === "published"
                ? "Save Changes to Published Test"
                : "Apply Draft Edits"}
            </button>
          </div>
        </div>

        {/* Scrollable Editor Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          {progress && (
            <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold animate-pulse">
              {progress}
            </div>
          )}

          {/* Metadata Edit Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <p className="text-xs font-bold uppercase text-slate-400">
              Paper Settings
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Test Title
                </label>
                <input
                  type="text"
                  value={draft.title || ""}
                  onChange={(e) => updateField("title", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Category
                </label>
                <select
                  value={draft.category || "SSC"}
                  onChange={(e) => updateField("category", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                >
                  {EXAM_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Duration (Min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={draft.durationMinutes}
                  onChange={(e) =>
                    updateField("durationMinutes", Number(e.target.value))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    +Marks
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    value={draft.positiveMarks}
                    onChange={(e) =>
                      updateField("positiveMarks", Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    -Neg
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={draft.negativeMarks}
                    onChange={(e) =>
                      updateField("negativeMarks", Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
            </div>

            {mode === "published" && (
              <label className="inline-flex items-center gap-2 pt-1 text-xs font-semibold text-indigo-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recacheEdited}
                  onChange={(e) => setRecacheEdited(e.target.checked)}
                  className="rounded accent-indigo-600"
                />
                Automatically regenerate shared Supabase AI doubts for any
                question whose answer I change
              </label>
            )}
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFilter("ALL")}
                className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${
                  filter === "ALL"
                    ? "bg-indigo-600 text-white"
                    : "bg-white border border-slate-300 text-slate-700"
                }`}
              >
                All Questions ({draft.questions.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter("AI_REVIEW")}
                className={`px-3.5 py-1.5 rounded-lg cursor-pointer ${
                  filter === "AI_REVIEW"
                    ? "bg-amber-600 text-white"
                    : "bg-white border border-amber-300 text-amber-800"
                }`}
              >
                AI Fallback / Unmatched ({aiReviewCount})
              </button>
            </div>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Q#, question text, or topic..."
              className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Questions List */}
          <div className="space-y-4">
            {visibleQuestions.map(({ q, idx }) => {
              const badge = getSourceBadge(q);
              return (
                <div
                  key={q.id || idx}
                  className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs"
                >
                  {/* Top Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-indigo-700">
                        Q{q.questionNumber || idx + 1}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {/* Quick Answer Key Switcher */}
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-500">
                        Correct:
                      </span>
                      {[0, 1, 2, 3].map((optIdx) => (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() =>
                            updateQuestion(idx, {
                              correctIndex: optIdx,
                              answerSource: "admin_edited",
                            })
                          }
                          className={`w-7 h-7 rounded-lg text-xs font-bold cursor-pointer transition ${
                            q.correctIndex === optIdx
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          {String.fromCharCode(65 + optIdx)}
                        </button>
                      ))}

                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(idx)}
                        title="Delete this question"
                        className="ml-2 px-2 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {/* Section / Topic / Difficulty */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={q.section || ""}
                      onChange={(e) =>
                        updateQuestion(idx, { section: e.target.value })
                      }
                      placeholder="Section"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={q.topic || ""}
                      onChange={(e) =>
                        updateQuestion(idx, { topic: e.target.value })
                      }
                      placeholder="Topic"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <select
                      value={q.difficulty || "Medium"}
                      onChange={(e) =>
                        updateQuestion(idx, { difficulty: e.target.value })
                      }
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                  </div>

                  {/* Question Text */}
                  <textarea
                    rows={2}
                    value={q.question || ""}
                    onChange={(e) =>
                      updateQuestion(idx, {
                        question: e.target.value,
                        answerSource: "admin_edited",
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />

                  {/* 4 Options */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(q.options || ["", "", "", ""]).map((opt, optIdx) => {
                      const isCorrect = q.correctIndex === optIdx;
                      return (
                        <div
                          key={optIdx}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                            isCorrect
                              ? "border-emerald-400 bg-emerald-50/70"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <span
                            className={`text-xs font-bold ${
                              isCorrect ? "text-emerald-700" : "text-slate-500"
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) =>
                              updateOption(idx, optIdx, e.target.value)
                            }
                            className="flex-1 bg-transparent text-xs text-slate-900 focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Explanation */}
                  <div>
                    <input
                      type="text"
                      value={q.explanation || ""}
                      onChange={(e) =>
                        updateQuestion(idx, { explanation: e.target.value })
                      }
                      placeholder="Short explanation..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}