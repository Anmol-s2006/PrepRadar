"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { computeAnalytics } from "@/lib/analytics";
import {
  findTestByIdWithDb,
  getAttemptByIdFromDb,
  getCurrentUserWithProfile,
  getLatestAttemptFromDb,
  saveAiReportToDb,
  saveRemedialTestToDb,
} from "@/lib/dbStore";
import AnalyticsCharts from "@/components/AnalyticsCharts";
import DoubtModal from "@/components/DoubtModal";

function getStatusBadge(status) {
  if (status === "Strong") return "bg-emerald-100 text-emerald-800";
  if (status === "Needs Polish") return "bg-amber-100 text-amber-800";
  return "bg-rose-100 text-rose-800";
}

function ResultPageContent() {
  const { id } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const attemptId = searchParams.get("attemptId");

  const [user, setUser] = useState(null);
  const [test, setTest] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(null);

  const [aiReport, setAiReport] = useState(null);
  const [aiMeta, setAiMeta] = useState(null);
  const [loadingAI, setLoadingAI] = useState(false);
  const [aiError, setAiError] = useState("");

  const [creatingSprint, setCreatingSprint] = useState(false);
  const [sprintError, setSprintError] = useState("");

  const [activeDoubtRow, setActiveDoubtRow] = useState(null);

  useEffect(() => {
    async function init() {
      const { user: currentUser } = await getCurrentUserWithProfile();
      if (!currentUser) {
        router.replace(`/login?next=/result/${id}`);
        return;
      }

      setUser(currentUser);

      const found = await findTestByIdWithDb(id, currentUser.id);
      setTest(found);

      if (found) {
        const loadedAttempt = attemptId
          ? await getAttemptByIdFromDb(currentUser.id, attemptId)
          : await getLatestAttemptFromDb(currentUser.id, found.id);

        if (loadedAttempt) {
          setAttempt(loadedAttempt);
          setAiReport(loadedAttempt.aiReport || null);
          setAiMeta(loadedAttempt.aiMeta || null);
        }
      }

      setLoaded(true);
    }

    init();
  }, [id, attemptId, router]);

  const analytics = useMemo(() => {
    if (!test || !attempt) return null;
    return computeAnalytics(test, attempt);
  }, [test, attempt]);

  async function handleGenerateAI(forceRefresh = false) {
    if (!analytics || !attempt || !test) return;

    if (!forceRefresh && attempt.aiReport) {
      setAiReport(attempt.aiReport);
      setAiMeta(attempt.aiMeta);
      return;
    }

    setLoadingAI(true);
    setAiError("");

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aiPayload: analytics.aiPayload }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI request failed.");

      setAiReport(json.report);
      setAiMeta(json.meta);

      await saveAiReportToDb(attempt.dbId, json.report, json.meta);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setLoadingAI(false);
    }
  }

  async function handleLaunchRemedialSprint() {
    if (!analytics || !test || !user) return;
    setCreatingSprint(true);
    setSprintError("");

    try {
      const res = await fetch("/api/remedial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam: test.exam,
          weakTopics: analytics.aiPayload.weakTopics,
          topMistakes: analytics.aiPayload.topMistakes,
          allSections: test.sections,
          positiveMarks: test.positiveMarks,
          negativeMarks: test.negativeMarks,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to build sprint.");

      await saveRemedialTestToDb(user.id, json.test);
      router.push(`/test/${json.test.id}`);
    } catch (err) {
      setSprintError(err.message);
      setCreatingSprint(false);
    }
  }

  if (!loaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        Loading your analytics from database...
      </div>
    );
  }

  if (!test) {
    return <div className="p-10 text-center">Test not found.</div>;
  }

  if (!attempt || !analytics) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-900 gap-4">
        <p className="text-lg">No saved attempt found for this test yet.</p>
        <Link
          href={`/test/${test.id}`}
          className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-semibold"
        >
          Take Test Now
        </Link>
      </div>
    );
  }

  const { overall, sections, questionRows, weakTopics } = analytics;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-bold">{test.title} — Analytics</h1>
              {test.isRemedial && (
                <span className="text-xs font-bold uppercase px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                  Remedial Sprint
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Saved in PostgreSQL • Deterministic Telemetry + AI Strategy Coach
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
            >
              Dashboard &amp; AIR
            </Link>
            <Link
              href={`/test/${test.id}`}
              className="px-4 py-2 rounded-lg bg-indigo-50 text-indigo-700 text-sm font-semibold hover:bg-indigo-100"
            >
              Retake Mock
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium hover:bg-slate-100"
            >
              Home
            </Link>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 uppercase">Total Score</p>
            <p className="text-2xl font-bold text-indigo-700 mt-1">
              {overall.score} / {overall.maxScore}
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 uppercase">Accuracy</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">
              {overall.accuracy}%
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 uppercase">Correct / Wrong</p>
            <p className="text-2xl font-bold mt-1">
              <span className="text-emerald-600">{overall.correct}</span> /{" "}
              <span className="text-rose-600">{overall.wrong}</span>
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-amber-200 bg-amber-50/40 shadow-sm">
            <p className="text-xs text-amber-800 uppercase font-semibold">
              Marks Left on Table
            </p>
            <p className="text-2xl font-bold text-amber-700 mt-1">
              {overall.marksLeftOnTable} pts
            </p>
            <p className="text-[11px] text-amber-700/80 mt-0.5">
              Missed Easy/Medium Qs
            </p>
          </div>
        </div>

        {/* One-Click AI Remedial Sprint Banner */}
        <section className="rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-200">
              Turn Mistakes Into Marks Immediately
            </span>
            <h2 className="text-xl font-bold">
              {weakTopics.length > 0
                ? "Generate a 5-Question AI Remedial Sprint"
                : "100% Score! Launch a Hard Level-Up Sprint"}
            </h2>
            <p className="text-sm text-indigo-100 max-w-2xl">
              {weakTopics.length > 0
                ? `Targets your exact missed topics (${weakTopics
                    .slice(0, 3)
                    .map((w) => w.topic)
                    .join(", ")}) with fresh trap-aware MCQs in a 5-minute drill.`
                : "Push your speed and accuracy with 5 harder exam-level questions generated on the fly."}
            </p>
            {sprintError && (
              <p className="text-xs text-rose-200 font-semibold pt-1">
                Error: {sprintError}
              </p>
            )}
          </div>

          <button
            onClick={handleLaunchRemedialSprint}
            disabled={creatingSprint}
            className="shrink-0 px-6 py-3 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 disabled:opacity-60 font-bold text-sm cursor-pointer transition shadow-sm"
          >
            {creatingSprint
              ? "Building Your Sprint..."
              : "Launch 5-Min Remedial Sprint →"}
          </button>
        </section>

        {/* Recharts Visualizations */}
        <AnalyticsCharts sections={sections} />

        {/* Section-Wise Breakdown Table */}
        <section className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <div className="p-5 border-b border-slate-100">
            <h2 className="font-bold text-lg">Section-Wise Breakdown</h2>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-slate-600 uppercase text-xs">
              <tr>
                <th className="p-4">Section</th>
                <th className="p-4">Score</th>
                <th className="p-4">Accuracy</th>
                <th className="p-4">C / W / Skip</th>
                <th className="p-4">Time Used</th>
                <th className="p-4">Avg / Q</th>
                <th className="p-4">Marks Left</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sections.map((s) => (
                <tr key={s.name}>
                  <td className="p-4 font-semibold">{s.name}</td>
                  <td className="p-4 font-bold text-indigo-700">
                    {s.score} / {s.maxScore}
                  </td>
                  <td className="p-4 font-semibold">{s.accuracy}%</td>
                  <td className="p-4">
                    <span className="text-emerald-600 font-medium">{s.correct}</span> /{" "}
                    <span className="text-rose-600 font-medium">{s.wrong}</span> /{" "}
                    <span className="text-slate-500">{s.unattempted}</span>
                  </td>
                  <td className="p-4 font-mono">{s.timeSec}s</td>
                  <td className="p-4 font-mono">{s.avgTimePerQ}s</td>
                  <td className="p-4 font-semibold text-amber-700">
                    {s.marksLeftOnTable} pts
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* AI Diagnostic & Strategy Coach */}
        <section className="bg-white rounded-2xl border border-indigo-200 p-6 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Gemini AI Strategist
              </span>
              <h2 className="text-xl font-bold mt-0.5">
                AI Diagnostic Report &amp; Custom Exam Strategy
              </h2>
            </div>

            <button
              onClick={() => handleGenerateAI(Boolean(aiReport))}
              disabled={loadingAI}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-sm cursor-pointer transition"
            >
              {loadingAI
                ? "Analyzing Telemetry..."
                : aiReport
                ? "Regenerate AI Strategy"
                : "Generate AI Analysis & Strategy"}
            </button>
          </div>

          {aiError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              <strong>Error:</strong> {aiError}
            </div>
          )}

          {!aiReport && !loadingAI && !aiError && (
            <p className="text-sm text-slate-600">
              Click <strong>Generate AI Analysis &amp; Strategy</strong> to get
              personalized section tips, optimal section attempt order, time
              caps, and a 3-day improvement plan — saved automatically to your
              account.
            </p>
          )}

          {aiReport && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-100">
                  <p className="text-xs font-bold uppercase text-indigo-700">
                    Headline Verdict
                  </p>
                  <p className="font-bold text-slate-900 mt-1">
                    {aiReport.headlineVerdict}
                  </p>
                  <p className="text-sm text-slate-700 mt-2">
                    {aiReport.overallSummary}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-rose-50 border border-rose-100">
                  <p className="text-xs font-bold uppercase text-rose-700">
                    Biggest Score Leak
                  </p>
                  <p className="text-sm font-medium text-rose-900 mt-2 leading-relaxed">
                    {aiReport.biggestScoreLeak}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="font-bold text-slate-800 mb-3">
                  Section-Wise AI Diagnosis &amp; Tips
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {aiReport.sectionInsights.map((item) => (
                    <div
                      key={item.section}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm">{item.section}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${getStatusBadge(
                            item.status
                          )}`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{item.diagnosis}</p>
                      <p className="text-xs font-semibold text-indigo-700">
                        Tip: {item.actionableTip}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-4">
                <h3 className="font-bold text-lg text-indigo-300">
                  Your Custom Exam-Hall Strategy
                </h3>

                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-400 mb-2">
                    Recommended Section Attempt Order
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {aiReport.examHallStrategy.recommendedAttemptOrder.map(
                      (sec, idx) => (
                        <span
                          key={sec}
                          className="px-3 py-1 rounded-lg bg-indigo-600 text-xs font-semibold"
                        >
                          {idx + 1}. {sec}
                        </span>
                      )
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-400 mb-2">
                      Strict Time Caps
                    </p>
                    <ul className="space-y-2 text-sm">
                      {aiReport.examHallStrategy.sectionTimeCaps.map((cap) => (
                        <li
                          key={cap.section}
                          className="bg-slate-800 p-3 rounded-lg"
                        >
                          <div className="flex justify-between font-semibold">
                            <span>{cap.section}</span>
                            <span className="text-amber-400">
                              {cap.suggestedMinutes} min
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 mt-1">
                            {cap.reason}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-400 mb-2">
                      Hard Skip &amp; Accuracy Rules
                    </p>
                    <ul className="space-y-2 text-sm">
                      {aiReport.examHallStrategy.hardSkipRules.map(
                        (rule, idx) => (
                          <li
                            key={idx}
                            className="bg-slate-800 p-3 rounded-lg text-slate-200 text-xs leading-relaxed"
                          >
                            • {rule}
                          </li>
                        )
                      )}
                    </ul>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="font-bold text-slate-800 mb-3">
                  3-Day Recovery Plan
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {aiReport.threeDayPlan.map((step) => (
                    <div
                      key={step.day}
                      className="p-4 rounded-xl border border-slate-200 bg-white"
                    >
                      <span className="text-xs font-bold text-indigo-600 uppercase">
                        {step.day}
                      </span>
                      <p className="font-bold text-sm mt-1">{step.focusTopic}</p>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                        {step.drillTask}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {aiMeta && (
                <p className="text-[11px] text-slate-400 text-right">
                  Generated by {aiMeta.model} • Key slot #{aiMeta.keySlotUsed} of{" "}
                  {aiMeta.totalKeysConfigured} (saved in PostgreSQL)
                </p>
              )}
            </div>
          )}
        </section>

        {/* Per-Question Telemetry & Doubt Solver Table */}
        <section className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <div className="p-5 border-b border-slate-100">
            <h2 className="font-bold text-lg">
              Per-Question Telemetry &amp; Trap-Aware Doubt Solver
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click AI Doubt on any question to see why your pick was a trap and
              the fastest shortcut.
            </p>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-slate-600 uppercase text-xs">
              <tr>
                <th className="p-4">Q#</th>
                <th className="p-4">Section &amp; Topic</th>
                <th className="p-4">Result</th>
                <th className="p-4">Time</th>
                <th className="p-4">Switches</th>
                <th className="p-4">Behavior Tag</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {questionRows.map((r) => (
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
                  <td className="p-4">{r.switches}</td>
                  <td className="p-4">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                      {r.tag}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <button
                      onClick={() => setActiveDoubtRow(r)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold cursor-pointer transition"
                    >
                      AI Doubt
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {activeDoubtRow && (
        <DoubtModal
          exam={test.exam}
          testId={test.id}
          row={activeDoubtRow}
          onClose={() => setActiveDoubtRow(null)}
        />
      )}
    </main>
  );
}

export default function ResultPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
          Loading analytics...
        </div>
      }
    >
      <ResultPageContent />
    </Suspense>
  );
}