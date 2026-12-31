"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function Navbar({
  user,
  profile,
  totalOfficialTests,
  onLoggedOut,
}) {
  const router = useRouter();
  const pathname = usePathname();

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    if (onLoggedOut) onLoggedOut();
    router.refresh();
  }

  const targets = profile?.target_exams || [];
  const primaryTarget = targets[0] || profile?.target_exam || "No target";
  const extraCount = Math.max(0, targets.length - 1);

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-20">
      <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-sm">
              PR
            </span>
            <div>
              <span className="font-bold text-lg tracking-tight text-slate-900">
                PrepRadar
              </span>
              <span className="hidden md:inline-block ml-2 text-xs text-slate-500">
                {totalOfficialTests} Official Tests Live
              </span>
            </div>
          </Link>

          {user && (
            <div className="hidden sm:flex items-center gap-1">
              <Link
                href="/"
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition ${
                  pathname === "/"
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Home
              </Link>
              <Link
                href="/dashboard"
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition ${
                  pathname === "/dashboard"
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Dashboard 
              </Link>
              <Link
                href="/profile"
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition ${
                  pathname === "/profile"
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Profile
              </Link>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <Link
                href="/profile"
                className="sm:hidden px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold"
              >
                Profile
              </Link>
              <Link
                href="/profile"
                className="text-right hidden sm:block hover:opacity-80 transition"
              >
                <p className="text-sm font-bold text-slate-900 leading-tight">
                  {profile?.full_name || "Student"}
                </p>
                <p className="text-[11px] text-indigo-600 font-semibold">
                  Target: {primaryTarget}
                  {extraCount > 0 ? ` +${extraCount}` : ""}
                </p>
              </Link>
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