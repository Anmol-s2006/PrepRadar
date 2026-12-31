"use client";

import { useEffect, useState } from "react";

export default function DoubtModal({ exam, testId, row, onClose }) {
  const [doubt, setDoubt] = useState(null);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!row) return;

    const cacheKey = `prep_radar_doubt_${testId}_${row.q.id}_${
      row.selected ?? "skip"
    }`;
    const cached = localStorage.getItem(cacheKey);

    if (cached) {
      const parsed = JSON.parse(cached);
      setDoubt(parsed.doubt);
      setMeta(parsed.meta);
      return;
    }

    async function fetchDoubt() {
      setLoading(true);
      setError("");
      setDoubt(null);

      try {
        const res = await fetch("/api/doubt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            exam,
            question: row.q.question,
            options: row.q.options,
            correctIndex: row.q.correctIndex,
            selectedIndex: row.selected,
            behaviorTag: row.tag,
            timeSec: row.timeSec,
            topic: row.q.topic,
          }),
        });

        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to solve doubt.");

        setDoubt(json.doubt);
        setMeta(json.meta);
        localStorage.setItem(cacheKey, JSON.stringify(json));
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    fetchDoubt();
  }, [exam, testId, row]);

  if (!row) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl border border-slate-200">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-slate-100 px-6 py-4 flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wide text-indigo-600">
              Trap-Aware AI Doubt Solver
            </span>
            <h3 className="font-bold text-slate-900">
              Q{row.index} • {row.q.topic} ({row.tag})
            </h3>
          </div>
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-sm font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Question & Options Review */}
          <div className="space-y-3">
            <p className="font-medium text-slate-900 leading-relaxed">
              {row.q.question}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
              {row.q.options.map((opt, idx) => {
                const isCorrect = idx === row.q.correctIndex;
                const isPicked = idx === row.selected;

                let style = "border-slate-200 bg-slate-50 text-slate-700";
                if (isCorrect) {
                  style =
                    "border-emerald-500 bg-emerald-50 text-emerald-900 font-semibold";
                } else if (isPicked && !isCorrect) {
                  style =
                    "border-rose-500 bg-rose-50 text-rose-900 font-semibold";
                }

                return (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${style}`}
                  >
                    <span>
                      <strong>{String.fromCharCode(65 + idx)}.</strong> {opt}
                    </span>
                    {isCorrect && (
                      <span className="text-[11px] uppercase font-bold text-emerald-700">
                        Correct
                      </span>
                    )}
                    {isPicked && !isCorrect && (
                      <span className="text-[11px] uppercase font-bold text-rose-700">
                        Your Pick
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Standard Explanation */}
          {row.q.explanation && (
            <div className="p-3.5 rounded-xl bg-slate-100 text-xs text-slate-700">
              <strong className="text-slate-900">Quick Solution: </strong>
              {row.q.explanation}
            </div>
          )}

          {/* AI Trap-Aware Analysis */}
          {loading && (
            <div className="p-6 text-center text-sm text-indigo-600 font-medium animate-pulse">
              Analyzing your trap pattern &amp; finding the fastest shortcut...
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              <strong>Error:</strong> {error}
            </div>
          )}

          {doubt && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-100">
                <p className="text-xs font-bold uppercase text-rose-700">
                  Why This Trap Caught You
                </p>
                <p className="text-sm text-rose-950 mt-1 leading-relaxed">
                  {doubt.trapAnalysis}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100">
                <p className="text-xs font-bold uppercase text-emerald-700">
                  Exam-Hall Shortcut
                </p>
                <p className="text-sm text-emerald-950 mt-1 leading-relaxed">
                  {doubt.examHallShortcut}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-100">
                <p className="text-xs font-bold uppercase text-indigo-700">
                  Core Concept Fix
                </p>
                <p className="text-sm text-indigo-950 mt-1 leading-relaxed">
                  {doubt.coreConcept}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900 text-white text-xs">
                <span className="text-amber-400 font-bold uppercase mr-2">
                  Lock-In Rule:
                </span>
                {doubt.oneLineTakeaway}
              </div>

              {meta && (
                <p className="text-[11px] text-slate-400 text-right">
                  {meta.model} • Key slot #{meta.keySlotUsed} (cached)
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}