"use client";

import { useEffect, useState } from "react";
import { mockTests } from "@/data/mockTests";
import {
  getOverallLeaderboardFromDb,
  getTestLeaderboardFromDb,
  getPublishedTestsFromDb,
} from "@/lib/dbStore";

function formatDuration(sec) {
  const s = Number(sec) || 0;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}m ${String(rem).padStart(2, "0")}s`;
}

function getRankBadge(rank) {
  const num = Number(rank);
  if (num === 1) return "bg-amber-100 text-amber-800 border border-amber-300";
  if (num === 2) return "bg-slate-200 text-slate-800 border border-slate-300";
  if (num === 3) return "bg-orange-100 text-orange-800 border border-orange-300";
  return "bg-slate-100 text-slate-700";
}

export default function LeaderboardCard({ currentUserId }) {
  const [officialTests, setOfficialTests] = useState(mockTests);
  const [selectedBoard, setSelectedBoard] = useState("OVERALL");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    getPublishedTestsFromDb()
      .then((dbTests) => {
        if (!cancelled) {
          setOfficialTests([...dbTests, ...mockTests]);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadBoard() {
      setLoading(true);
      setError("");

      try {
        const data =
          selectedBoard === "OVERALL"
            ? await getOverallLeaderboardFromDb()
            : await getTestLeaderboardFromDb(selectedBoard);

        if (!cancelled) {
          setRows(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Failed to load leaderboard.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadBoard();
    return () => {
      cancelled = true;
    };
  }, [selectedBoard]);

  const myEntry = rows.find((r) => r.user_id === currentUserId);
  const isOverall = selectedBoard === "OVERALL";

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Live Supabase Rankings
          </span>
          <h2 className="font-bold text-xl text-slate-900 mt-0.5">
            All-India Rank (AIR) Leaderboard
          </h2>
          <p className="text-xs text-slate-500">
            {isOverall
              ? "Ranked by combined best score across official mocks & PYQs"
              : "Ranked by best attempt (score, then accuracy, then fastest time)"}
          </p>
        </div>

        <select
          value={selectedBoard}
          onChange={(e) => setSelectedBoard(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 max-w-xs"
        >
          <option value="OVERALL">🏆 Overall All-India Rank</option>
          {officialTests.map((t) => (
            <option key={t.id} value={t.id}>
              {t.exam} — {t.title}
            </option>
          ))}
        </select>
      </div>

      {/* Logged-in Student's Rank Highlight */}
      {myEntry && !loading && (
        <div className="rounded-xl bg-slate-900 text-white p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="px-3 py-1.5 rounded-lg bg-indigo-600 font-bold text-sm">
              AIR #{myEntry.rank_num}
            </span>
            <div>
              <p className="text-sm font-bold">
                Your Standing ({myEntry.student_name})
              </p>
              <p className="text-xs text-slate-300">
                Out of {myEntry.total_participants} aspirant
                {Number(myEntry.total_participants) === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-5 text-sm">
            <div>
              <p className="text-[11px] uppercase text-slate-400">Percentile</p>
              <p className="font-bold text-emerald-400">
                {myEntry.percentile}%ile
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-slate-400">
                {isOverall ? "Total Score" : "Best Score"}
              </p>
              <p className="font-bold text-amber-300">
                {isOverall
                  ? `${myEntry.total_score} / ${myEntry.total_max_score}`
                  : `${myEntry.score} / ${myEntry.max_score}`}
              </p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
          <strong>Leaderboard Error:</strong> {error}. Make sure you ran the
          Step 1 SQL functions in Supabase SQL Editor.
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500 animate-pulse">
          Calculating live All-India Ranks...
        </div>
      ) : rows.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          No attempts recorded on this leaderboard yet. Be the first to claim
          AIR #1!
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-slate-600 uppercase text-xs">
              <tr>
                <th className="p-3.5">AIR</th>
                <th className="p-3.5">Aspirant</th>
                <th className="p-3.5">Target</th>
                <th className="p-3.5">
                  {isOverall ? "Total Best Score" : "Best Score"}
                </th>
                <th className="p-3.5">
                  {isOverall ? "Avg Accuracy" : "Accuracy"}
                </th>
                <th className="p-3.5">
                  {isOverall ? "Mocks Taken" : "Time Used"}
                </th>
                <th className="p-3.5 text-right">Percentile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const isMe = r.user_id === currentUserId;
                return (
                  <tr
                    key={`${r.user_id}-${r.rank_num}`}
                    className={isMe ? "bg-indigo-50/70 font-medium" : ""}
                  >
                    <td className="p-3.5">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-lg text-xs font-bold ${getRankBadge(
                          r.rank_num
                        )}`}
                      >
                        #{r.rank_num}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="font-semibold text-slate-900">
                        {r.student_name}
                      </span>
                      {isMe && (
                        <span className="ml-2 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                          You
                        </span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        {r.target_exam}
                      </span>
                    </td>
                    <td className="p-3.5 font-bold text-indigo-700">
                      {isOverall
                        ? `${r.total_score} / ${r.total_max_score} (${r.avg_score_pct}%)`
                        : `${r.score} / ${r.max_score}`}
                    </td>
                    <td className="p-3.5 font-semibold text-emerald-700">
                      {isOverall ? r.avg_accuracy : r.accuracy}%
                    </td>
                    <td className="p-3.5 font-mono text-xs text-slate-600">
                      {isOverall
                        ? `${r.tests_taken} mock${
                            Number(r.tests_taken) === 1 ? "" : "s"
                          }`
                        : formatDuration(r.total_time_used_sec)}
                    </td>
                    <td className="p-3.5 text-right font-semibold text-slate-800">
                      {r.percentile}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}