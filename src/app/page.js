"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { EXAM_CATEGORIES, mockTests } from "@/data/mockTests";
import {
  deleteCustomTest,
  getCustomTests,
  hasAttemptedTest,
} from "@/lib/testStore";

const TABS = [
  { id: "ALL", label: "All Exams" },
  ...EXAM_CATEGORIES.map((c) => ({ id: c.id, label: c.label })),
  { id: "PYQ", label: "PYQ Papers" },
  { id: "REMEDIAL", label: "My Remedial Sprints" },
];

export default function HomePage() {
  const [activeTab, setActiveTab] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [remedialTests, setRemedialTests] = useState([]);
  const [attemptedMap, setAttemptedMap] = useState({});

  useEffect(() => {
    // Only keep personal remedial sprints from localStorage
    const savedSprints = getCustomTests().filter((t) => t.isRemedial);
    setRemedialTests(savedSprints);

    const all = [...mockTests, ...savedSprints];
    const map = {};
    all.forEach((t) => {
      map[t.id] = hasAttemptedTest(t.id);
    });
    setAttemptedMap(map);
  }, []);

  const allTests = useMemo(() => {
    return [...mockTests, ...remedialTests];
  }, [remedialTests]);

  const filteredTests = useMemo(() => {
    return allTests.filter((t) => {
      const matchesTab =
        activeTab === "ALL"
          ? !t.isRemedial
          : activeTab === "PYQ"
          ? Boolean(t.isPyqParsed)
          : activeTab === "REMEDIAL"
          ? Boolean(t.isRemedial)
          : t.category === activeTab;

      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.exam.toLowerCase().includes(q) ||
        t.sections.some((s) => s.toLowerCase().includes(q));

      return matchesTab && matchesSearch;
    });
  }, [allTests, activeTab, searchQuery]);

  function handleDeleteSprint(id) {
    const updated = deleteCustomTest(id).filter((t) => t.isRemedial);
    setRemedialTests(updated);
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      {/* Clean Student Navbar (No public upload button) */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-sm">
              EA
            </span>
            <div>
              <span className="font-bold text-lg tracking-tight">ExamAI</span>
              <span className="hidden sm:inline-block ml-2 text-xs text-slate-500">
                Smart CBT Test Series &amp; AI Coach
              </span>
            </div>
          </div>

          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            {mockTests.length} Official Tests Live
          </span>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        {/* Hero Banner */}
        <header className="rounded-2xl bg-slate-900 text-white p-7 space-y-2">
          <span className="inline-block px-3 py-1 text-xs font-semibold rounded-full bg-indigo-500/20 text-indigo-300">
            Multi-Exam Mock Series + AI Behavioral Telemetry
          </span>
          <h1 className="text-3xl font-bold tracking-tight">
            Practice Like Testbook. Diagnose Like a Topper.
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
            Attempt official full-pattern mocks and Previous Year Papers across
            SSC, Defence, Banking, and Railways — with per-question time traps,
            option-switch tracking, custom AI strategy, and 5-minute Remedial
            Sprints.
          </p>
        </header>

        {/* Exam Category Filter Bar + Search */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap cursor-pointer transition ${
                    isActive
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search exam, title, or section..."
            className="w-full md:w-64 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </section>

        {/* Test Series Cards */}
        {filteredTests.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <p className="text-slate-600 font-medium">
              {activeTab === "REMEDIAL"
                ? "No Remedial Sprints yet. Finish any mock test and launch a 5-min sprint from your analytics page."
                : "No official tests published in this section yet."}
            </p>
          </div>
        ) : (
          <section className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredTests.map((test) => {
              const attempted = attemptedMap[test.id];

              return (
                <div
                  key={test.id}
                  className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between hover:border-indigo-300 transition"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                          {test.exam}
                        </span>
                        {test.isPyqParsed && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            Official PYQ
                          </span>
                        )}
                        {test.isRemedial && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            Remedial
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-500">
                        +{test.positiveMarks} / -{test.negativeMarks}
                      </span>
                    </div>

                    <h2 className="text-lg font-bold leading-snug">
                      {test.title}
                    </h2>

                    <div className="flex gap-3 text-xs text-slate-600 mt-3">
                      <span>{test.questions.length} Qs</span>
                      <span>•</span>
                      <span>{test.durationMinutes} Mins</span>
                      <span>•</span>
                      <span>{test.sections.length} Sections</span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 mt-4">
                      {test.sections.map((sec) => (
                        <span
                          key={sec}
                          className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md"
                        >
                          {sec}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center gap-2">
                    <Link
                      href={`/test/${test.id}`}
                      className="flex-1 text-center bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 rounded-xl text-sm transition"
                    >
                      {attempted ? "Retake Test" : "Start Test"}
                    </Link>

                    {attempted && (
                      <Link
                        href={`/result/${test.id}`}
                        className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-xs transition"
                      >
                        Analysis
                      </Link>
                    )}

                    {test.isRemedial && (
                      <button
                        onClick={() => handleDeleteSprint(test.id)}
                        title="Delete remedial sprint"
                        className="px-2.5 py-2 rounded-xl border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-500 text-xs font-semibold cursor-pointer transition"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}