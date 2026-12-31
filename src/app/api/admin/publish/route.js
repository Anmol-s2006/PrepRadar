import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { createAdminClient } from "@/lib/supabase/admin";

const PUBLISHED_FILE_PATH = path.join(
  process.cwd(),
  "src",
  "data",
  "publishedPyqs.json"
);

async function readPublishedPyqs() {
  try {
    const raw = await fs.readFile(PUBLISHED_FILE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writePublishedPyqs(tests) {
  await fs.writeFile(
    PUBLISHED_FILE_PATH,
    JSON.stringify(tests, null, 2),
    "utf8"
  );
}

// Verify developer passkey & list currently published PYQs
export async function GET(request) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json(
      { error: "Invalid developer passkey." },
      { status: 401 }
    );
  }

  const published = await readPublishedPyqs();
  return NextResponse.json({
    authorized: true,
    published,
  });
}

// Publish a brand-new PYQ globally into src/data/publishedPyqs.json
export async function POST(request) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json(
      { error: "Unauthorized. Developer passkey required." },
      { status: 401 }
    );
  }

  try {
    const { test } = await request.json();

    if (!test || !test.id || !Array.isArray(test.questions)) {
      return NextResponse.json(
        { error: "Invalid test object." },
        { status: 400 }
      );
    }

    const sanitizedTest = {
      ...test,
      sections: [...new Set(test.questions.map((q) => q.section || "General"))],
    };

    const existing = await readPublishedPyqs();
    const updated = [
      sanitizedTest,
      ...existing.filter((t) => t.id !== sanitizedTest.id),
    ];

    await writePublishedPyqs(updated);

    return NextResponse.json({
      ok: true,
      totalPublished: updated.length,
      published: updated,
    });
  } catch (error) {
    if (error?.code === "EROFS") {
      return NextResponse.json(
        {
          error:
            "Production hosting has a read-only filesystem. Publish locally in dev mode and push to GitHub, or move published PYQs into Supabase DB.",
        },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { error: error.message || "Failed to publish PYQ." },
      { status: 500 }
    );
  }
}

// Edit & update an already-published PYQ (questions, answers, metadata) + clean stale doubt_cache
export async function PUT(request) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json(
      { error: "Unauthorized. Developer passkey required." },
      { status: 401 }
    );
  }

  try {
    const { test } = await request.json();

    if (!test || !test.id || !Array.isArray(test.questions)) {
      return NextResponse.json(
        { error: "Invalid test payload." },
        { status: 400 }
      );
    }

    const existing = await readPublishedPyqs();
    const prevIndex = existing.findIndex((t) => t.id === test.id);

    if (prevIndex === -1) {
      return NextResponse.json(
        { error: "Published test not found." },
        { status: 404 }
      );
    }

    const prevTest = existing[prevIndex];
    const prevById = new Map(
      (prevTest.questions || []).map((q) => [q.id, q])
    );

    // Detect questions whose answer key or options/text changed so we invalidate stale cached doubts
    const changedQuestionIds = [];
    for (const q of test.questions) {
      const oldQ = prevById.get(q.id);
      if (
        !oldQ ||
        oldQ.correctIndex !== q.correctIndex ||
        oldQ.question !== q.question ||
        JSON.stringify(oldQ.options) !== JSON.stringify(q.options)
      ) {
        changedQuestionIds.push(q.id);
      }
    }

    // Also clear cache for any deleted questions
    const currentIds = new Set(test.questions.map((q) => q.id));
    for (const oldQ of prevTest.questions || []) {
      if (!currentIds.has(oldQ.id)) {
        changedQuestionIds.push(oldQ.id);
      }
    }

    const updatedTest = {
      ...prevTest,
      ...test,
      sections: [...new Set(test.questions.map((q) => q.section || "General"))],
      updatedAt: new Date().toISOString(),
    };

    const nextList = [...existing];
    nextList[prevIndex] = updatedTest;

    await writePublishedPyqs(nextList);

    // Clear stale shared doubt_cache entries for modified questions
    let clearedCacheCount = 0;
    if (changedQuestionIds.length > 0) {
      const adminDb = createAdminClient();
      if (adminDb) {
        const { error: delError } = await adminDb
          .from("doubt_cache")
          .delete()
          .eq("test_id", updatedTest.id)
          .in("question_id", changedQuestionIds);

        if (!delError) {
          clearedCacheCount = changedQuestionIds.length;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      test: updatedTest,
      published: nextList,
      changedQuestionIds,
      clearedCacheCount,
    });
  } catch (error) {
    if (error?.code === "EROFS") {
      return NextResponse.json(
        {
          error:
            "Production hosting has a read-only filesystem. Edit locally in dev mode and push to GitHub, or move published PYQs into Supabase DB.",
        },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { error: error.message || "Failed to update published PYQ." },
      { status: 500 }
    );
  }
}

// Remove a published PYQ by ID (and clean up its shared doubt_cache)
export async function DELETE(request) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json(
      { error: "Unauthorized. Developer passkey required." },
      { status: 401 }
    );
  }

  try {
    const { id } = await request.json();
    const existing = await readPublishedPyqs();
    const updated = existing.filter((t) => t.id !== id);

    await writePublishedPyqs(updated);

    const adminDb = createAdminClient();
    if (adminDb && id) {
      await adminDb.from("doubt_cache").delete().eq("test_id", id);
    }

    return NextResponse.json({
      ok: true,
      published: updated,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to delete published PYQ." },
      { status: 500 }
    );
  }
}