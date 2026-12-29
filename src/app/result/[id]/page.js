"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getTestById } from "@/data/mockTests";

function getBehaviorTag(question, selectedIdx, log) {
  const timeSec = Math.round((log?.timeSpentMs || 0) / 1000);
  const history = log?.optionHistory || [];
  const isAttempted = selectedIdx !== undefined;
  const isCorrect = selectedIdx === question.correctIndex;

  if (!isAttempted) {
    return timeSec >= 45 ? "Time Sink (Skipped)" : "Skipped";
  }
  if (!isCorrect && history.includes(question.correctIndex)) {
    return "Second-Guess Loss";
  }
  if (!isCorrect && timeSec >= 60) {
    return "Ego Trap";
  }
  if (!isCorrect && question.difficulty === "Easy" && timeSec <= 15) {
    return "Rushed Silly Error";
  }
  if (isCorrect && timeSec >= 60) {
    return "Slow Correct";
  }
  return isCorrect ? "Clean Hit" : "Concept Gap";
}

export default function ResultPage() {
  const { id } = useParams();
  const test = getTestById(id);
  const [attempt, setAttempt] = useState(null);

  useEffect(() => {
    if (!test) return;
    const saved = localStorage.getItem(`examai_attempt_${test.id}`);
    if (saved) {
      setAttempt(JSON.parse(saved));
    }
  }, [test]);

  if (!test) {
    return <div className="p-10 text-center">Test not found.</div>;
  }

  if (!attempt) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-900 gap-4">
        <p className="text-lg">No attempt found for this test yet.</p>
        <Link
          href={`/test/${test.id}`}
          className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-semibold"
        >
          Take Test Now
        </Link>
      </div>
    );
  }

  let correct = 0;
  let wrong = 0;
  let unattempted = 0;

  const rows = test.questions.map((q, index) => {
    const selected = attempt.answers[q.id];
    const log = attempt.telemetry[q.id] || {
      timeSpentMs: 0,
      visits: 0,
      optionHistory: [],
    };
    const isAttempted = selected !== undefined;
    const isCorrect = selected === q.correctIndex;

    if (!isAttempted) unattempted++;
    else if (isCorrect) correct++;
    else wrong++;

    const switches = Math.max(0, (log.optionHistory?.length || 0) - 1);
    const timeSec = Math.round((log.timeSpentMs || 0) / 1000);
    const tag = getBehaviorTag(q, selected, log);

    return { index: index + 1, q, selected, isAttempted, isCorrect, timeSec, visits: log.visits, switches, tag };
  });

  const score = correct * test.positiveMarks - wrong * test.negativeMarks;
  const maxScore = test.questions.length * test.positiveMarks;
  const accuracy =
    correct + wrong > 0 ? Math.round((correct / (correct + wrong)) * 100) : 0;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">{test.title} — Telemetry Report</h1>
            <p className="text-sm text-slate-500 mt-1">
              Raw behavioral tracking active. AI Diagnostic Engine coming next.
            </p>
          </div>
          <Link
            href="/"
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium hover:bg-slate-100"
          >
            Back to Home
          </Link>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs text-slate-500 uppercase">Score</p>
            <p className="text-2xl font-bold text-indigo-700 mt-1">
              {score} / {maxScore}
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs text-slate-500 uppercase">Accuracy</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{accuracy}%</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs text-slate-500 uppercase">Correct / Wrong</p>
            <p className="text-2xl font-bold mt-1">
              <span className="text-emerald-600">{correct}</span> /{" "}
              <span className="text-rose-600">{wrong}</span>
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs text-slate-500 uppercase">Skipped</p>
            <p className="text-2xl font-bold text-slate-600 mt-1">{unattempted}</p>
          </div>
        </div>

        {/* Per-Question Telemetry Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-slate-600 uppercase text-xs">
              <tr>
                <th className="p-4">Q#</th>
                <th className="p-4">Section & Topic</th>
                <th className="p-4">Result</th>
                <th className="p-4">Time</th>
                <th className="p-4">Visits</th>
                <th className="p-4">Switches</th>
                <th className="p-4">Behavior Tag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.q.id}>
                  <td className="p-4 font-bold">Q{r.index}</td>
                  <td className="p-4">
                    <div className="font-medium">{r.q.topic}</div>
                    <div className="text-xs text-slate-500">{r.q.section}</div>
                  </td>
                  <td className="p-4 font-semibold">
                    {!r.isAttempted ? (
                      <span className="text-slate-500">Skipped</span>
                    ) : r.isCorrect ? (
                      <span className="text-emerald-600">Correct</span>
                    ) : (
                      <span className="text-rose-600">Wrong</span>
                    )}
                  </td>
                  <td className="p-4 font-mono">{r.timeSec}s</td>
                  <td className="p-4">{r.visits}</td>
                  <td className="p-4">{r.switches}</td>
                  <td className="p-4">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                      {r.tag}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}