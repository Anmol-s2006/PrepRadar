const LETTER_TO_INDEX = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  1: 0,
  2: 1,
  3: 2,
  4: 3,
};

export function parseAnswerKeyText(rawText) {
  const map = {};
  if (!rawText || typeof rawText !== "string") return map;

  // Matches formats like: "1-A", "1. (B)", "Q2: C", "3) d", "4 -> 2", "5 A"
  const regex = /(?:^|[\s,;|])(?:Q\.?\s*)?(\d{1,3})\s*(?:[\.\)\-:\s>]+)\(?\s*([A-Da-d1-4])\s*\)?(?=$|[\s,;|])/g;

  let match;
  while ((match = regex.exec(rawText)) !== null) {
    const qNum = Number(match[1]);
    const token = match[2].toUpperCase();
    const idx = LETTER_TO_INDEX[token];

    if (qNum >= 1 && qNum <= 300 && idx !== undefined) {
      map[qNum] = idx;
    }
  }

  return map;
}

export function letterOrIndexToOptionIndex(val) {
  if (typeof val === "number" && val >= 0 && val <= 3) return val;
  const clean = String(val || "").trim().toUpperCase();
  return LETTER_TO_INDEX[clean];
}