"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function Navbar({ user, profile, totalOfficialTests, onLoggedOut }) {
  const router = useRouter();

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    if (onLoggedOut) onLoggedOut();
    router.refresh();
  }

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-20">
      <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-sm">
            EA
          </span>
          <div>
            <span className="font-bold text-lg tracking-tight text-slate-900">
              ExamAI
            </span>
            <span className="hidden sm:inline-block ml-2 text-xs text-slate-500">
              {totalOfficialTests} Official Tests Live
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <div className="text-right hidden sm:block">
                <p className="text-sm font-bold text-slate-900 leading-tight">
                  {profile?.full_name || "Student"}
                </p>
                <p className="text-[11px] text-indigo-600 font-semibold">
                  Target: {profile?.target_exam || "SSC"}
                </p>
              </div>
              <button
                onClick={handleLogout}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer transition"
              >
                Logout
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
            >
              Login / Sign Up
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}