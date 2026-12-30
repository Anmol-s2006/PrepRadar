import { NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { createAdminClient } from "@/lib/supabase/admin";

async function fetchAllOfficialTests(supabase) {
  const { data, error } = await supabase
    .from("official_tests")
    .select("test_data")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data || []).map((row) => row.test_data);
}

// Verify developer passkey & list currently published PYQs from PostgreSQL
export async function GET(request) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json(
      { error: "Invalid developer passkey." },
      { status: 401 }
    );
  }

  try {
    const supabase = createAdminClient();
    const published = await fetchAllOfficialTests(supabase);

    return NextResponse.json({
      authorized: true,
      published,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to load published PYQs." },
      { status: 500 }
    );
  }
}

// Publish extracted PYQ JSON directly into Supabase PostgreSQL (no PDF stored)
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

    const supabase = createAdminClient();

    const { error: upsertError } = await supabase
      .from("official_tests")
      .upsert({
        id: test.id,
        category: test.category || "SSC",
        exam: test.exam || "General",
        title: test.title || "Official PYQ Mock",
        test_data: test,
      });

    if (upsertError) throw new Error(upsertError.message);

    const published = await fetchAllOfficialTests(supabase);

    return NextResponse.json({
      ok: true,
      totalPublished: published.length,
      published,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to publish PYQ to database." },
      { status: 500 }
    );
  }
}

// Delete a published official PYQ from Supabase PostgreSQL
export async function DELETE(request) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json(
      { error: "Unauthorized. Developer passkey required." },
      { status: 401 }
    );
  }

  try {
    const { id } = await request.json();
    if (!id) {
      return NextResponse.json({ error: "Missing test ID." }, { status: 400 });
    }

    const supabase = createAdminClient();

    const { error: deleteError } = await supabase
      .from("official_tests")
      .delete()
      .eq("id", id);

    if (deleteError) throw new Error(deleteError.message);

    const published = await fetchAllOfficialTests(supabase);

    return NextResponse.json({
      ok: true,
      published,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to delete published PYQ." },
      { status: 500 }
    );
  }
}