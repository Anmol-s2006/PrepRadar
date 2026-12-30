"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { mockTests } from "@/data/mockTests";
import Navbar from "@/components/Navbar";
import ScoreTrendChart from "@/components/ScoreTrendChart";
import LeaderboardCard from "@/components/LeaderboardCard";
import {
  getAllUserAttemptsFromDb,
  getCurrentUserWithProfile,
} from "@/lib/dbStore";

function formatDateTime(iso) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDuration(sec) {
  const s = Number(sec) || 0;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}m ${String(rem).padStart(2, "0")}s`;
}

export default function StudentDashboardPage() {
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL"); // ALL | OFFICIAL | REMEDIAL

  useEffect(() => {
    async function loadDashboard() {
      const { user: currentUser, profile: currentProfile } =
        await getCurrentUserWithProfile();

      if (!currentUser) {
        router.replace("/login?next=/dashboard");
        return;
      }

      setUser(currentUser);
      setProfile(currentProfile);

      try {
        const list = await getAllUserAttemptsFromDb(currentUser.id);
        setAttempts(list);
      } catch (err) {
        console.error("Failed to fetch attempts:", err);
      } finally {
        setLoading(false);
      }
    }

    loadDashboard();
  }, [router]);

  const stats = useMemo(() => {
    if (attempts.length === 0) {
      return {
        totalAttempts: 0,
        avgScorePct: 0,
        avgAccuracy: 0,
        bestScorePct: 0,
      };
    }

    let scorePctSum = 0;
    let accuracySum = 0;
    let bestScorePct = 0;

    attempts.forEach((a) => {
      const max = Number(a.max_score) || 1;
      const pct = Math.max(0, Math.round((Number(a.score) / max) * 100));
      scorePctSum += pct;
      accuracySum += Number(a.accuracy) || 0;
      if (pct > bestScorePct) bestScorePct = pct;
    });

    return {
      totalAttempts: attempts.length,
      avgScorePct: Math.round(scorePctSum / attempts.length),
      avgAccuracy: Math.round(accuracySum / attempts.length),
      bestScorePct,
    };
  }, [attempts]);

  const filteredAttempts = useMemo(() => {
    return attempts.filter((a) => {
      const isRemedial = a.test_id.startsWith("remedial-");
      const matchesType =
        typeFilter === "ALL"
          ? true
          : typeFilter === "REMEDIAL"
          ? isRemedial
          : !isRemedial;

      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        a.test_title.toLowerCase().includes(q) ||
        a.exam.toLowerCase().includes(q);

      return matchesType && matchesSearch;
    });
  }, [attempts, search, typeFilter]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        Loading your Student Dashboard...
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar
        user={user}
        profile={profile}
        totalOfficialTests={mockTests.length}
        onLoggedOut={() => router.replace("/")}
      />

      <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Performance Hub
            </span>
            <h1 className="text-3xl font-bold tracking-tight mt-0.5">
              {profile?.full_name || "Student"}&apos;s Dashboard
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Target Track: <strong>{profile?.target_exam || "SSC"}</strong> •
              Full attempt history, score progression &amp; All-India Rankings
            </p>
          </div>

          <Link
            href="/"
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition shadow-sm"
          >
            + Attempt New Mock
          </Link>
        </header>

        {/* Summary KPI Cards */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 uppercase">Mocks Completed</p>
            <p className="text-3xl font-bold text-slate-900 mt-1">
              {stats.totalAttempts}
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 uppercase">Average Score</p>
            <p className="text-3xl font-bold text-indigo-700 mt-1">
              {stats.avgScorePct}%
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 uppercase">Average Accuracy</p>
            <p className="text-3xl font-bold text-emerald-600 mt-1">
              {stats.avgAccuracy}%
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-amber-200 bg-amber-50/40 shadow-sm">
            <p className="text-xs text-amber-800 uppercase font-semibold">
              Personal Best
            </p>
            <p className="text-3xl font-bold text-amber-700 mt-1">
              {stats.bestScorePct}%
            </p>
          </div>
        </section>

        {/* Score & Accuracy Trend Graph */}
        <ScoreTrendChart attempts={attempts} />

        {/* Live All-India Rank Leaderboard */}
        <LeaderboardCard currentUserId={user?.id} />

        {/* Full Mock Attempt History Table */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-lg">Full Mock Attempt History</h2>
              <p className="text-xs text-slate-500">
                Click View Analysis on any row to reopen that exact attempt&apos;s
                telemetry and AI report
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-semibold">
                {["ALL", "OFFICIAL", "REMEDIAL"].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setTypeFilter(tab)}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                      typeFilter === tab
                        ? "bg-white text-indigo-700 shadow-sm"
                        : "text-slate-600"
                    }`}
                  >
                    {tab === "ALL"
                      ? "All"
                      : tab === "OFFICIAL"
                      ? "Official"
                      : "Remedial"}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by test or exam..."
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {filteredAttempts.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-slate-600">
                No matching mock attempts found yet.
              </p>
              <Link
                href="/"
                className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Browse Mock Tests
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100 text-slate-600 uppercase text-xs">
                  <tr>
                    <th className="p-4">Date &amp; Time</th>
                    <th className="p-4">Mock Test</th>
                    <th className="p-4">Score</th>
                    <th className="p-4">Accuracy</th>
                    <th className="p-4">Time Used</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAttempts.map((a) => {
                    const max = Number(a.max_score) || 1;
                    const pct = Math.max(
                      0,
                      Math.round((Number(a.score) / max) * 100)
                    );
                    const isRemedial = a.test_id.startsWith("remedial-");

                    return (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="p-4 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(a.submitted_at)}
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">
                              {a.test_title}
                            </span>
                            {isRemedial && (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                Remedial
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-indigo-600 font-medium">
                            {a.exam}
                          </span>
                        </td>
                        <td className="p-4">
                          <span className="font-bold text-indigo-700">
                            {a.score} / {a.max_score}
                          </span>
                          <span className="ml-1.5 text-xs text-slate-500">
                            ({pct}%)
                          </span>
                        </td>
                        <td className="p-4 font-semibold text-emerald-600">
                          {a.accuracy}%
                        </td>
                        <td className="p-4 font-mono text-xs text-slate-600">
                          {formatDuration(a.total_time_used_sec)}
                        </td>
                        <td className="p-4 text-right whitespace-nowrap space-x-2">
                          <Link
                            href={`/result/${a.test_id}?attemptId=${a.id}`}
                            className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition"
                          >
                            View Analysis
                          </Link>
                          <Link
                            href={`/test/${a.test_id}`}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition"
                          >
                            Retake
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}