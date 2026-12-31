import { GoogleGenAI } from "@google/genai";

let roundRobinIndex = 0;
const keyCooldownUntil = new Map();

const SAFETY_SETTINGS = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
];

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

function isKeyQuotaOrAuthError(err) {
  const status = err?.status || err?.code;
  const msg = String(err?.message || "").toLowerCase();

  return (
    status === 429 ||
    status === 403 ||
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("api key not valid")
  );
}

function isRetryableError(err) {
  // Never waste other keys retrying the exact same prompt on RECITATION or MAX_TOKENS
  if (
    err?.finishReason === "RECITATION" ||
    err?.finishReason === "MAX_TOKENS"
  ) {
    return false;
  }

  const status = err?.status || err?.code;
  const msg = String(err?.message || "").toLowerCase();

  return (
    isKeyQuotaOrAuthError(err) ||
    status === 500 ||
    status === 503 ||
    msg.includes("overloaded") ||
    msg.includes("empty response") ||
    msg.includes("json")
  );
}

function extractTextFromResponse(response) {
  try {
    if (typeof response?.text === "string" && response.text.trim()) {
      return response.text.trim();
    }
  } catch {
    // response.text getter can throw when a candidate is filtered
  }

  const parts = response?.candidates?.[0]?.content?.parts || [];
  return parts
    .filter((p) => !p?.thought && typeof p?.text === "string")
    .map((p) => p.text)
    .join("")
    .trim();
}

function cleanJsonString(raw) {
  return raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateStructuredJSON({
  prompt,
  contents,
  systemInstruction,
  responseJsonSchema,
  temperature,
}) {
  const keys = getApiKeys();

  if (keys.length === 0) {
    throw new Error(
      "No Gemini API keys configured. Add GEMINI_API_KEYS to .env.local and restart the server."
    );
  }

  const model = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
  const isGemini35OrNewer = /^gemini-(3\.[5-9]|4)/i.test(model);

  const now = Date.now();
  const startIndex = roundRobinIndex % keys.length;
  roundRobinIndex = (roundRobinIndex + 1) % keys.length;

  const finalContents = contents || prompt;
  const totalAttempts = Math.max(keys.length, 2);

  let lastError = null;
  let attemptsMade = 0;

  for (let offset = 0; offset < totalAttempts; offset++) {
    const idx = (startIndex + offset) % keys.length;
    const apiKey = keys[idx];
    const cooldownEnd = keyCooldownUntil.get(apiKey) || 0;

    if (cooldownEnd > now && offset < totalAttempts - 1) {
      continue;
    }

    attemptsMade += 1;

    try {
      const ai = new GoogleGenAI({ apiKey });

      const config = {
        systemInstruction,
        responseMimeType: "application/json",
        responseJsonSchema,
        maxOutputTokens: 32768,
        safetySettings: SAFETY_SETTINGS,
      };

      if (!isGemini35OrNewer && typeof temperature === "number") {
        config.temperature = temperature;
      }

      const response = await ai.models.generateContent({
        model,
        contents: finalContents,
        config,
      });

      const rawText = extractTextFromResponse(response);

      if (!rawText) {
        const candidate = response?.candidates?.[0];
        const finishReason = candidate?.finishReason || "UNKNOWN";
        const blockReason = response?.promptFeedback?.blockReason || "NONE";

        console.warn(
          `[GeminiPool] Empty response on key #${idx + 1} | model=${model} | finishReason=${finishReason} | blockReason=${blockReason}`
        );

        const emptyErr = new Error(
          `Empty response from Gemini model (finishReason: ${finishReason}, blockReason: ${blockReason}).`
        );
        emptyErr.finishReason = finishReason;
        throw emptyErr;
      }

      const parsed = JSON.parse(cleanJsonString(rawText));

      return {
        data: parsed,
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
        `[GeminiPool] Key #${idx + 1} failed (${err?.finishReason || err?.status || "error"}): ${errMsg}`
      );

      if (isKeyQuotaOrAuthError(err)) {
        const cooldownMs = errMsg.toLowerCase().includes("api key not valid")
          ? 10 * 60 * 1000
          : 60 * 1000;
        keyCooldownUntil.set(apiKey, Date.now() + cooldownMs);
      }

      if (isRetryableError(err) && offset < totalAttempts - 1) {
        await sleep(800);
        continue;
      }

      throw err;
    }
  }

  throw new Error(
    `All Gemini attempts (${attemptsMade}) failed. Last error: ${
      lastError?.message || "Unknown error"
    }`
  );
}