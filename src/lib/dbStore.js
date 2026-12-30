import { createClient } from "@/lib/supabase/client";
import { getTestById } from "@/data/mockTests";

export async function getCurrentUserWithProfile() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { user: null, profile: null };

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, target_exam")
    .eq("id", user.id)
    .maybeSingle();

  return {
    user,
    profile: profile || {
      full_name:
        user.user_metadata?.full_name || user.email?.split("@")[0] || "Student",
      target_exam: user.user_metadata?.target_exam || "SSC",
    },
  };
}

export async function saveAttemptToDb(userId, test, payload, overall) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("attempts")
    .insert({
      user_id: userId,
      test_id: test.id,
      test_title: test.title,
      exam: test.exam,
      score: overall.score,
      max_score: overall.maxScore,
      accuracy: overall.accuracy,
      total_time_used_sec: payload.totalTimeUsedSec,
      answers: payload.answers,
      marked_for_review: payload.markedForReview,
      telemetry: payload.telemetry,
      attempt_order: payload.attemptOrder,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

function mapAttemptRow(data) {
  if (!data) return null;
  return {
    dbId: data.id,
    testId: data.test_id,
    submittedAt: data.submitted_at,
    totalTimeUsedSec: data.total_time_used_sec,
    answers: data.answers || {},
    markedForReview: data.marked_for_review || {},
    telemetry: data.telemetry || {},
    attemptOrder: data.attempt_order || [],
    aiReport: data.ai_report || null,
    aiMeta: data.ai_meta || null,
  };
}

export async function getLatestAttemptFromDb(userId, testId) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("attempts")
    .select("*")
    .eq("user_id", userId)
    .eq("test_id", testId)
    .order("submitted_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return mapAttemptRow(data);
}

export async function getAttemptByIdFromDb(userId, attemptId) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("attempts")
    .select("*")
    .eq("user_id", userId)
    .eq("id", attemptId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return mapAttemptRow(data);
}

export async function getAllUserAttemptsFromDb(userId) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("attempts")
    .select(
      "id, test_id, test_title, exam, score, max_score, accuracy, total_time_used_sec, submitted_at"
    )
    .eq("user_id", userId)
    .order("submitted_at", { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);
  return data || [];
}

export async function saveAiReportToDb(attemptDbId, report, meta) {
  const supabase = createClient();

  const { error } = await supabase
    .from("attempts")
    .update({
      ai_report: report,
      ai_meta: meta,
    })
    .eq("id", attemptDbId);

  if (error) throw new Error(error.message);
}

export async function getAttemptedTestIdsFromDb(userId) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("attempts")
    .select("test_id")
    .eq("user_id", userId);

  if (error || !data) return {};

  const map = {};
  data.forEach((row) => {
    map[row.test_id] = true;
  });
  return map;
}

export async function saveRemedialTestToDb(userId, testObj) {
  const supabase = createClient();

  const { error } = await supabase.from("custom_tests").upsert({
    id: testObj.id,
    user_id: userId,
    test_data: testObj,
  });

  if (error) throw new Error(error.message);
}

export async function getRemedialTestsFromDb(userId) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("custom_tests")
    .select("test_data")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error || !data) return [];
  return data.map((row) => row.test_data);
}

export async function deleteRemedialTestFromDb(userId, testId) {
  const supabase = createClient();

  await supabase
    .from("custom_tests")
    .delete()
    .eq("id", testId)
    .eq("user_id", userId);

  await supabase
    .from("attempts")
    .delete()
    .eq("test_id", testId)
    .eq("user_id", userId);
}

export async function getPublishedTestsFromDb() {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("official_tests")
    .select("test_data")
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data.map((row) => row.test_data);
}

export async function findTestByIdWithDb(id, userId) {
  // 1. Check built-in starter mocks
  const staticTest = getTestById(id);
  if (staticTest) return staticTest;

  const supabase = createClient();

  // 2. Check developer-published official PYQs in PostgreSQL
  const { data: official } = await supabase
    .from("official_tests")
    .select("test_data")
    .eq("id", id)
    .maybeSingle();

  if (official?.test_data) return official.test_data;

  // 3. Check student's personal AI Remedial Sprints
  if (!userId) return null;

  const { data: custom } = await supabase
    .from("custom_tests")
    .select("test_data")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  return custom?.test_data || null;
}

export async function getOverallLeaderboardFromDb() {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_overall_leaderboard");
  if (error) throw new Error(error.message);
  return data || [];
}

export async function getTestLeaderboardFromDb(testId) {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_test_leaderboard", {
    p_test_id: testId,
  });
  if (error) throw new Error(error.message);
  return data || [];
}