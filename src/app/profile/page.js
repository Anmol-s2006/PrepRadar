"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EXAM_CATEGORIES, mockTests } from "@/data/mockTests";
import Navbar from "@/components/Navbar";
import {
  getCurrentUserWithProfile,
  updateUserProfileInDb,
} from "@/lib/dbStore";

const PRESET_TARGETS = [
  ...EXAM_CATEGORIES.map((c) => c.id),
  "SSC CGL",
  "SSC CHSL",
  "UPSC CDS",
  "AFCAT",
  "IBPS PO",
  "SBI Clerk",
  "RRB NTPC",
];

export default function ProfilePage() {
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState("");
  const [targetExams, setTargetExams] = useState([]);
  const [customTarget, setCustomTarget] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    async function loadProfile() {
      const { user: currentUser, profile: currentProfile } =
        await getCurrentUserWithProfile();

      if (!currentUser) {
        router.replace("/login?next=/profile");
        return;
      }

      setUser(currentUser);
      setProfile(currentProfile);
      setFullName(currentProfile?.full_name || "");
      setTargetExams(currentProfile?.target_exams || []);
      setLoading(false);
    }

    loadProfile();
  }, [router]);

  async function saveProfileToDb(nextName, nextTargets, successText) {
    if (!user) return;
    setSaving(true);
    setError("");
    setStatusMsg("");

    try {
      const updated = await updateUserProfileInDb(user.id, {
        fullName: nextName,
        targetExams: nextTargets,
      });

      setProfile(updated);
      setFullName(updated.full_name);
      setTargetExams(updated.target_exams || []);
      setStatusMsg(successText);
    } catch (err) {
      setError(err.message || "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveName(e) {
    e.preventDefault();
    if (!fullName.trim()) {
      setError("Display name cannot be empty.");
      return;
    }
    await saveProfileToDb(fullName, targetExams, "Profile name updated!");
  }

  async function handleAddTarget(examName) {
    const clean = String(examName || "").trim();
    if (!clean) return;

    const alreadyExists = targetExams.some(
      (t) => t.toLowerCase() === clean.toLowerCase()
    );
    if (alreadyExists) {
      setError(`"${clean}" is already in your targets.`);
      return;
    }

    if (targetExams.length >= 8) {
      setError("You can add up to 8 target exams.");
      return;
    }

    const nextTargets = [...targetExams, clean];
    setCustomTarget("");
    await saveProfileToDb(
      fullName,
      nextTargets,
      `Added "${clean}" to your target exams.`
    );
  }

  async function handleRemoveTarget(examToRemove) {
    const nextTargets = targetExams.filter((t) => t !== examToRemove);
    await saveProfileToDb(
      fullName,
      nextTargets,
      `Removed "${examToRemove}" from your targets.`
    );
  }

  async function handleMakePrimary(examToPromote) {
    const nextTargets = [
      examToPromote,
      ...targetExams.filter((t) => t !== examToPromote),
    ];
    await saveProfileToDb(
      fullName,
      nextTargets,
      `"${examToPromote}" is now your primary target (shown on AIR Leaderboard).`
    );
  }

  function handleCustomSubmit(e) {
    e.preventDefault();
    handleAddTarget(customTarget);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        Loading your profile...
      </div>
    );
  }

  const initialLetter = (fullName || user?.email || "S")
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar
        user={user}
        profile={profile}
        totalOfficialTests={mockTests.length}
        onLoggedOut={() => router.replace("/")}
      />

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white font-bold text-2xl flex items-center justify-center shadow-sm">
              {initialLetter}
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Student Profile
              </span>
              <h1 className="text-2xl font-bold tracking-tight">
                {profile?.full_name || "Aspirant"}
              </h1>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
          </div>

          <div className="flex gap-2">
            <Link
              href="/dashboard"
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold"
            >
              Dashboard &amp; AIR
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              Browse Mocks
            </Link>
          </div>
        </header>

        {/* Feedback Banners */}
        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
            {statusMsg}
          </div>
        )}

        {/* Section 1: Basic Student Info */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div>
            <h2 className="font-bold text-lg">Account Details</h2>
            <p className="text-xs text-slate-500">
              This display name appears on your Dashboard and the All-India Rank
              Leaderboard.
            </p>
          </div>

          <form
            onSubmit={handleSaveName}
            className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Display Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your name"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Verified Email (Read-only)
              </label>
              <input
                type="email"
                value={user?.email || ""}
                disabled
                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500 cursor-not-allowed"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition"
              >
                {saving ? "Saving..." : "Save Name"}
              </button>
            </div>
          </form>
        </section>

        {/* Section 2: Add / Remove Target Exams */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg">My Target Exams</h2>
              <span className="text-xs font-semibold text-slate-500">
                {targetExams.length} / 8 added
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Add the exams you are preparing for or remove them anytime. Your
              first target acts as your <strong>Primary Target</strong>.
            </p>
          </div>

          {/* Active Targets List */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-2.5">
              Selected Targets
            </p>

            {targetExams.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-sm text-slate-500 text-center">
                No target exams selected yet. Click any exam below or add your
                own!
              </div>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {targetExams.map((exam, idx) => {
                  const isPrimary = idx === 0;
                  return (
                    <div
                      key={exam}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-semibold ${
                        isPrimary
                          ? "bg-indigo-50 border-indigo-300 text-indigo-900"
                          : "bg-slate-50 border-slate-200 text-slate-800"
                      }`}
                    >
                      <span>{exam}</span>

                      {isPrimary ? (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-600 text-white">
                          Primary
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleMakePrimary(exam)}
                          title="Set as Primary Target"
                          className="text-[11px] text-indigo-600 hover:underline cursor-pointer"
                        >
                          Make Primary
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleRemoveTarget(exam)}
                        title={`Remove ${exam}`}
                        className="ml-1 w-5 h-5 rounded-full bg-white hover:bg-rose-100 text-slate-500 hover:text-rose-600 flex items-center justify-center text-xs cursor-pointer transition"
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick-Add Popular Exams */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
              Quick Add Popular Exams
            </p>
            <div className="flex flex-wrap gap-2">
              {PRESET_TARGETS.map((preset) => {
                const isAdded = targetExams.some(
                  (t) => t.toLowerCase() === preset.toLowerCase()
                );

                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={isAdded || saving}
                    onClick={() => handleAddTarget(preset)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      isAdded
                        ? "bg-slate-100 text-slate-400 cursor-not-allowed line-through"
                        : "bg-white border border-slate-300 text-slate-700 hover:border-indigo-500 hover:text-indigo-700 cursor-pointer"
                    }`}
                  >
                    + {preset}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Target Input */}
          <form
            onSubmit={handleCustomSubmit}
            className="pt-4 border-t border-slate-100 space-y-2"
          >
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-400">
              Add Custom Target Exam
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={35}
                value={customTarget}
                onChange={(e) => setCustomTarget(e.target.value)}
                placeholder="e.g. SSC Tech, NDA, State PCS, GATE..."
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                disabled={saving || !customTarget.trim()}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition"
              >
                Add Target
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}