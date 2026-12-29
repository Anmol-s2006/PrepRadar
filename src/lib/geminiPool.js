import { GoogleGenAI } from "@google/genai";

// In-memory state persists across requests in the same server instance
let roundRobinIndex = 0;
const keyCooldownUntil = new Map(); // key -> timestamp (ms)

function getApiKeys() {
  const multi = process.env.GEMINI_API_KEYS || "";
  const single = process.env.GEMINI_API_KEY || "";

  const keys = multi
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);

  if (keys.length === 0 && single.trim()) {
    keys.push(single.trim());
  }

  return keys;
}

function isRetryableKeyError(err) {
  const status = err?.status || err?.code;
  const msg = String(err?.message || "").toLowerCase();

  return (
    status === 429 ||
    status === 503 ||
    status === 403 ||
    status === 400 ||
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("overloaded") ||
    msg.includes("api key not valid")
  );
}

export async function generateStructuredJSON({
  prompt,
  systemInstruction,
  responseJsonSchema,
}) {
  const keys = getApiKeys();

  if (keys.length === 0) {
    throw new Error(
      "No Gemini API keys configured. Add GEMINI_API_KEYS to .env.local and restart the server."
    );
  }

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const now = Date.now();
  const startIndex = roundRobinIndex % keys.length;
  roundRobinIndex = (roundRobinIndex + 1) % keys.length;

  let lastError = null;
  let attemptsMade = 0;

  for (let offset = 0; offset < keys.length; offset++) {
    const idx = (startIndex + offset) % keys.length;
    const apiKey = keys[idx];
    const cooldownEnd = keyCooldownUntil.get(apiKey) || 0;

    // Skip keys currently cooling down unless every key is in cooldown
    if (cooldownEnd > now && offset < keys.length - 1) {
      continue;
    }

    attemptsMade += 1;

    try {
      const ai = new GoogleGenAI({ apiKey });

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseJsonSchema,
          temperature: 0.3,
        },
      });

      const rawText = response.text;
      if (!rawText) {
        throw new Error("Empty response from Gemini model.");
      }

      return {
        data: JSON.parse(rawText),
        meta: {
          model,
          keySlotUsed: idx + 1,
          totalKeysConfigured: keys.length,
        },
      };
    } catch (err) {
      lastError = err;
      const errMsg = String(err?.message || "");
      console.warn(
        `[GeminiPool] Key #${idx + 1} failed (${err?.status || "error"}): ${errMsg}`
      );

      if (isRetryableKeyError(err)) {
        // Put rate-limited key on 60s cooldown, invalid key on 10 min cooldown
        const cooldownMs = errMsg.toLowerCase().includes("api key not valid")
          ? 10 * 60 * 1000
          : 60 * 1000;
        keyCooldownUntil.set(apiKey, Date.now() + cooldownMs);
        continue;
      }

      // Non-quota bug (like malformed schema) — stop immediately
      throw err;
    }
  }

  throw new Error(
    `All ${keys.length} Gemini API key(s) failed after ${attemptsMade} attempt(s). Last error: ${
      lastError?.message || "Unknown error"
    }`
  );
}