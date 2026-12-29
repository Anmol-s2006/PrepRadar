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
  { id: "PYQ", label: "My AI PYQs" },
  { id: "REMEDIAL", label: "Remedial Sprints" },
];

export default function HomePage() {
  const [activeTab, setActiveTab] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [customTests, setCustomTests] = useState([]);
  const [attemptedMap, setAttemptedMap] = useState({});

  useEffect(() => {
    const savedCustom = getCustomTests();
    setCustomTests(savedCustom);

    const all = [...savedCustom, ...mockTests];
    const map = {};
    all.forEach((t) => {
      map[t.id] = hasAttemptedTest(t.id);
    });
    setAttemptedMap(map);
  }, []);

  const allTests = useMemo(() => {
    return [...customTests, ...mockTests];
  }, [customTests]);

  const filteredTests = useMemo(() => {
    return allTests.filter((t) => {
      const matchesTab =
        activeTab === "ALL"
          ? true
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

  function handleDelete(id) {
    const updated = deleteCustomTest(id);
    setCustomTests(updated);
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-sm">
              EA
            </span>
            <div>
              <span className="font-bold text-lg tracking-tight">ExamAI</span>
              <span className="hidden sm:inline-block ml-2 text-xs text-slate-500">
                Behavior-Tracked CBT Platform
              </span>
            </div>
          </div>

          <Link
            href="/upload"
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition shadow-sm"
          >
            + Upload PYQ PDF
          </Link>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        {/* Hero Banner */}
        <header className="rounded-2xl bg-slate-900 text-white p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-block px-3 py-1 text-xs font-semibold rounded-full bg-indigo-500/20 text-indigo-300">
              Multi-Exam Test Series + AI PYQ Parser
            </span>
            <h1 className="text-3xl font-bold tracking-tight">
              Practice Like Testbook. Diagnose Like a Topper.
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Every mock tracks per-question time traps, option switches, and
              marks left on the table — or upload any PYQ PDF to generate a
              custom CBT test in seconds.
            </p>
          </div>

          <Link
            href="/upload"
            className="shrink-0 px-5 py-3 rounded-xl bg-white text-slate-900 hover:bg-indigo-50 font-bold text-sm text-center transition"
          >
            Parse a PYQ PDF →
          </Link>
        </header>

        {/* Exam Category Filter Bar + Search */}
        <section className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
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
          </div>
        </section>

        {/* Test Series Cards */}
        {filteredTests.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-slate-600 font-medium">
              No mock tests in this category yet.
            </p>
            <Link
              href="/upload"
              className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
            >
              Upload a PYQ PDF to Create One
            </Link>
          </div>
        ) : (
          <section className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredTests.map((test) => {
              const attempted = attemptedMap[test.id];
              const isCustom = Boolean(test.isPyqParsed || test.isRemedial);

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
                            AI PYQ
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

                    {isCustom && (
                      <button
                        onClick={() => handleDelete(test.id)}
                        title="Delete custom test"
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