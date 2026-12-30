"use client";

import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

function formatShortDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="bg-slate-900 text-white rounded-xl p-3 shadow-lg text-xs space-y-1 border border-slate-700">
      <p className="font-bold text-indigo-300">{item.testTitle}</p>
      <p className="text-slate-400">
        {item.exam} • {item.dateLabel}
      </p>
      <div className="pt-1 space-y-0.5">
        <p>
          Score:{" "}
          <strong className="text-indigo-300">
            {item.rawScore} / {item.maxScore} ({item.scorePct}%)
          </strong>
        </p>
        <p>
          Accuracy:{" "}
          <strong className="text-emerald-400">{item.accuracy}%</strong>
        </p>
      </div>
    </div>
  );
}

export default function ScoreTrendChart({ attempts }) {
  const [examFilter, setExamFilter] = useState("ALL");

  const examOptions = useMemo(() => {
    const set = new Set(attempts.map((a) => a.exam));
    return ["ALL", ...Array.from(set)];
  }, [attempts]);

  const chartData = useMemo(() => {
    const filtered =
      examFilter === "ALL"
        ? attempts
        : attempts.filter((a) => a.exam === examFilter);

    // Reverse to chronological order (oldest -> latest)
    return [...filtered]
      .reverse()
      .slice(-20)
      .map((a, idx) => {
        const max = Number(a.max_score) || 1;
        const score = Number(a.score) || 0;
        const scorePct = Math.max(0, Math.round((score / max) * 100));

        return {
          label: `#${idx + 1} (${formatShortDate(a.submitted_at)})`,
          dateLabel: formatShortDate(a.submitted_at),
          testTitle: a.test_title,
          exam: a.exam,
          rawScore: score,
          maxScore: max,
          scorePct,
          accuracy: Number(a.accuracy) || 0,
        };
      });
  }, [attempts, examFilter]);

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-lg text-slate-900">
            Score &amp; Accuracy Progression
          </h2>
          <p className="text-xs text-slate-500">
            Tracks your last 20 attempts chronologically to spot momentum or
            accuracy dips
          </p>
        </div>

        {examOptions.length > 2 && (
          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
          >
            {examOptions.map((ex) => (
              <option key={ex} value={ex}>
                {ex === "ALL" ? "All Exams" : ex}
              </option>
            ))}
          </select>
        )}
      </div>

      {chartData.length === 0 ? (
        <div className="h-64 flex items-center justify-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          Complete your first mock test to unlock your progression graph.
        </div>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 10, right: 20, left: -10, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Line
                type="monotone"
                dataKey="scorePct"
                name="Score %"
                stroke="#4f46e5"
                strokeWidth={3}
                dot={{ r: 4 }}
                activeDot={{ r: 6 }}
              />
              <Line
                type="monotone"
                dataKey="accuracy"
                name="Accuracy %"
                stroke="#10b981"
                strokeWidth={2.5}
                strokeDasharray="5 5"
                dot={{ r: 3.5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}