import Link from "next/link";
import { mockTests } from "@/data/mockTests";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="max-w-5xl mx-auto px-6 py-12">
        <header className="mb-10">
          <span className="inline-block px-3 py-1 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-700 mb-3">
            AI-Powered CBT Mock Platform
          </span>
          <h1 className="text-4xl font-bold tracking-tight">ExamAI</h1>
          <p className="text-slate-600 mt-2 max-w-2xl">
            Take realistic mock tests that track how you think — time traps,
            option switches, and section pacing — not just your final score.
          </p>
        </header>

        <section className="grid gap-6 md:grid-cols-2">
          {mockTests.map((test) => (
            <div
              key={test.id}
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                    {test.exam}
                  </span>
                  <span className="text-xs text-slate-500">
                    +{test.positiveMarks} / -{test.negativeMarks} marking
                  </span>
                </div>

                <h2 className="text-xl font-bold">{test.title}</h2>

                <div className="flex gap-4 text-sm text-slate-600 mt-3">
                  <span>{test.questions.length} Questions</span>
                  <span>•</span>
                  <span>{test.durationMinutes} Mins</span>
                  <span>•</span>
                  <span>{test.sections.length} Sections</span>
                </div>

                <div className="flex flex-wrap gap-2 mt-4">
                  {test.sections.map((sec) => (
                    <span
                      key={sec}
                      className="text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md"
                    >
                      {sec}
                    </span>
                  ))}
                </div>
              </div>

              <Link
                href={`/test/${test.id}`}
                className="mt-6 block w-full text-center bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-xl transition"
              >
                Start Mock Test
              </Link>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}