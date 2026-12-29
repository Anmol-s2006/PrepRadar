import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/adminAuth";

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

// Publish a parsed PYQ globally into src/data/publishedPyqs.json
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

    const existing = await readPublishedPyqs();
    const updated = [test, ...existing.filter((t) => t.id !== test.id)];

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
            "Production hosting has a read-only filesystem. Publish locally in dev mode and push to GitHub, or connect a database like Supabase.",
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

// Remove a published PYQ by ID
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