"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { computeAnalytics } from "@/lib/analytics";
import {
  findTestByIdWithDb,
  getCurrentUserWithProfile,
  saveAttemptToDb,
} from "@/lib/dbStore";

export default function TestPage() {
  const { id } = useParams();
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [test, setTest] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [markedForReview, setMarkedForReview] = useState({});
  const [timeLeft, setTimeLeft] = useState(null);

  const telemetryRef = useRef({});
  const questionStartRef = useRef(Date.now());
  const attemptOrderRef = useRef([]);
  const hasSubmittedRef = useRef(false);

  useEffect(() => {
    async function init() {
      const { user: currentUser } = await getCurrentUserWithProfile();
      if (!currentUser) {
        router.replace(`/login?next=/test/${id}`);
        return;
      }

      setUser(currentUser);

      const found = await findTestByIdWithDb(id, currentUser.id);
      setTest(found);
      setLoaded(true);

      if (!found) return;

      setTimeLeft(found.durationMinutes * 60);
      hasSubmittedRef.current = false;

      const initial = {};
      found.questions.forEach((q, idx) => {
        initial[q.id] = {
          timeSpentMs: 0,
          visits: idx === 0 ? 1 : 0,
          visited: idx === 0,
          optionHistory: [],
        };
      });

      telemetryRef.current = initial;
      attemptOrderRef.current = [found.questions[0].id];
      questionStartRef.current = Date.now();
    }

    init();
  }, [id, router]);

  function flushCurrentQuestionTime(qId) {
    const now = Date.now();
    const elapsed = now - questionStartRef.current;
    if (telemetryRef.current[qId]) {
      telemetryRef.current[qId].timeSpentMs += elapsed;
    }
    questionStartRef.current = now;
  }

  function goToQuestion(nextIndex) {
    if (!test || nextIndex < 0 || nextIndex >= test.questions.length) return;
    if (nextIndex === currentIndex) return;

    const currentQ = test.questions[currentIndex];
    const nextQ = test.questions[nextIndex];

    flushCurrentQuestionTime(currentQ.id);

    if (telemetryRef.current[nextQ.id]) {
      telemetryRef.current[nextQ.id].visited = true;
      telemetryRef.current[nextQ.id].visits += 1;
    }
    attemptOrderRef.current.push(nextQ.id);

    setCurrentIndex(nextIndex);
  }

  async function handleSubmit() {
    if (!test || !user || hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;
    setSubmitting(true);
    setSubmitError("");

    const currentQ = test.questions[currentIndex];
    flushCurrentQuestionTime(currentQ.id);

    const payload = {
      testId: test.id,
      submittedAt: new Date().toISOString(),
      totalTimeUsedSec: test.durationMinutes * 60 - (timeLeft || 0),
      answers,
      markedForReview,
      telemetry: telemetryRef.current,
      attemptOrder: attemptOrderRef.current,
    };

    try {
      const { overall } = computeAnalytics(test, payload);
      await saveAttemptToDb(user.id, test, payload, overall);
      router.push(`/result/${test.id}`);
    } catch (err) {
      hasSubmittedRef.current = false;
      setSubmitting(false);
      setSubmitError(err.message || "Failed to save attempt to database.");
    }
  }

  useEffect(() => {
    if (!test) return;

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [test]);

  useEffect(() => {
    if (timeLeft === 0 && test) {
      handleSubmit();
    }
  }, [timeLeft, test]);

  if (!loaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        Loading test...
      </div>
    );
  }

  if (!test) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-900">
        <p className="text-lg font-medium">Test not found.</p>
      </div>
    );
  }

  const currentQ = test.questions[currentIndex];
  const selectedOption = answers[currentQ.id];
  const displayTime = timeLeft ?? test.durationMinutes * 60;

  function handleSelectOption(optionIdx) {
    setAnswers((prev) => ({ ...prev, [currentQ.id]: optionIdx }));

    const qLog = telemetryRef.current[currentQ.id];
    if (qLog) {
      const lastPicked = qLog.optionHistory[qLog.optionHistory.length - 1];
      if (lastPicked !== optionIdx) {
        qLog.optionHistory.push(optionIdx);
      }
    }
  }

  function handleClearResponse() {
    setAnswers((prev) => {
      const updated = { ...prev };
      delete updated[currentQ.id];
      return updated;
    });
  }

  function handleToggleReviewAndNext() {
    setMarkedForReview((prev) => ({
      ...prev,
      [currentQ.id]: !prev[currentQ.id],
    }));
    if (currentIndex < test.questions.length - 1) {
      goToQuestion(currentIndex + 1);
    }
  }

  function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function getPaletteColor(q, idx) {
    const isCurrent = idx === currentIndex;
    const isAnswered = answers[q.id] !== undefined;
    const isReview = markedForReview[q.id];
    const isVisited = telemetryRef.current[q.id]?.visited;

    let base = "bg-slate-200 text-slate-700";
    if (isReview) base = "bg-purple-600 text-white";
    else if (isAnswered) base = "bg-emerald-600 text-white";
    else if (isVisited) base = "bg-rose-500 text-white";

    return `${base} ${isCurrent ? "ring-2 ring-offset-2 ring-indigo-600" : ""}`;
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-bold text-lg">{test.title}</h1>
            {test.isRemedial && (
              <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                AI Remedial Sprint
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            {test.focusSummary ||
              `+${test.positiveMarks} for correct, -${test.negativeMarks} for wrong`}
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div
            className={`px-4 py-1.5 rounded-lg font-mono font-bold text-lg ${
              displayTime < 60
                ? "bg-rose-100 text-rose-700"
                : "bg-slate-100 text-slate-800"
            }`}
          >
            ⏱ {formatTime(displayTime)}
          </div>

          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold px-4 py-2 rounded-lg text-sm cursor-pointer"
          >
            {submitting ? "Saving..." : "Submit Test"}
          </button>
        </div>
      </header>

      {submitError && (
        <div className="bg-rose-50 border-b border-rose-200 px-6 py-2 text-xs text-rose-700 font-medium">
          Error saving attempt: {submitError}
        </div>
      )}

      {/* Section Tabs */}
      <div className="bg-white border-b border-slate-200 px-6 py-2 flex gap-2 overflow-x-auto">
        {test.sections.map((section) => {
          const isActive = currentQ.section === section;
          const firstIndexOfSection = test.questions.findIndex(
            (q) => q.section === section
          );

          return (
            <button
              key={section}
              onClick={() => goToQuestion(firstIndexOfSection)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap cursor-pointer transition ${
                isActive
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {section}
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      <div className="flex-1 max-w-6xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-4 gap-6">
        <section className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-5">
              <span className="font-bold text-indigo-700">
                Question {currentIndex + 1} of {test.questions.length}
              </span>
              <div className="flex gap-2 text-xs">
                <span className="bg-slate-100 px-2.5 py-1 rounded-md font-medium">
                  {currentQ.topic}
                </span>
                <span className="bg-amber-50 text-amber-700 px-2.5 py-1 rounded-md font-medium">
                  {currentQ.difficulty}
                </span>
              </div>
            </div>

            <p className="text-lg font-medium leading-relaxed mb-6">
              {currentQ.question}
            </p>

            <div className="space-y-3">
              {currentQ.options.map((opt, idx) => {
                const isSelected = selectedOption === idx;
                return (
                  <button
                    key={idx}
                    onClick={() => handleSelectOption(idx)}
                    className={`w-full text-left p-4 rounded-xl border transition cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-50 font-semibold text-indigo-900"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                        isSelected
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-6 mt-8 border-t border-slate-100">
            <div className="flex gap-2">
              <button
                onClick={handleClearResponse}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium hover:bg-slate-50 cursor-pointer"
              >
                Clear Response
              </button>
              <button
                onClick={handleToggleReviewAndNext}
                className="px-4 py-2 rounded-lg bg-purple-100 text-purple-800 text-sm font-medium hover:bg-purple-200 cursor-pointer"
              >
                Mark for Review &amp; Next
              </button>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => goToQuestion(currentIndex - 1)}
                disabled={currentIndex === 0}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                onClick={() => goToQuestion(currentIndex + 1)}
                disabled={currentIndex === test.questions.length - 1}
                className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
              >
                Save &amp; Next
              </button>
            </div>
          </div>
        </section>

        <aside className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm h-fit">
          <h2 className="font-bold text-sm uppercase tracking-wide text-slate-500 mb-4">
            Question Palette
          </h2>

          <div className="grid grid-cols-4 gap-2.5 mb-6">
            {test.questions.map((q, idx) => (
              <button
                key={q.id}
                onClick={() => goToQuestion(idx)}
                className={`h-10 rounded-lg font-semibold text-sm cursor-pointer transition ${getPaletteColor(
                  q,
                  idx
                )}`}
              >
                {idx + 1}
              </button>
            ))}
          </div>

          <div className="space-y-2 text-xs text-slate-600 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-emerald-600" /> Answered
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-rose-500" /> Not Answered
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-purple-600" /> Marked for Review
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-slate-200" /> Not Visited
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}