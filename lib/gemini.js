import { GoogleGenAI } from "@google/genai";
import process from "node:process";

const GEMINI_MODELS = ["gemini-helium", "gemini-3.5-flash-lite"];
const ALLOWED_LANGUAGES = new Set([
  "English",
  "Hindi",
  "Kannada",
  "Telugu",
  "Tamil",
  "Malayalam",
]);

function createServiceError(message, status, code) {
  const error = new Error(message);
  error.status = status;
  if (code) error.code = code;
  return error;
}

function sanitizeField(value, maxLength = 300) {
  if (value === undefined || value === null || value === "") {
    return "Not provided";
  }
  return String(value).replace(/\s+/g, " ").trim().slice(0, maxLength) || "Not provided";
}

function extractAnswerText(interaction) {
  if (typeof interaction?.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }

  if (Array.isArray(interaction?.steps)) {
    const text = interaction.steps
      .filter((step) => step?.type === "model_output" && Array.isArray(step.content))
      .flatMap((step) => step.content)
      .filter((part) => part?.type === "text" && typeof part.text === "string")
      .map((part) => part.text)
      .join("")
      .trim();
    if (text) return text;
  }

  return "";
}

function isRetryableStatus(status) {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

function mapGeminiError(error, model) {
  const rawStatus = Number(error?.status ?? error?.statusCode);
  const status = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus < 600
    ? rawStatus
    : 502;
  const rawMessage = String(error?.message || "");
  const normalized = rawMessage.toLowerCase();

  if (status === 401 || normalized.includes("api_key_invalid") || normalized.includes("api key not valid")) {
    return createServiceError(
      "The configured GEMINI_API_KEY was rejected. Please verify it in Settings > Secrets.",
      401,
      "INVALID_API_KEY"
    );
  }
  if (status === 403 || normalized.includes("permission_denied")) {
    return createServiceError(
      "Permission denied by Gemini API. Check that GEMINI_API_KEY is valid and enabled in Settings > Secrets.",
      403,
      "PERMISSION_DENIED"
    );
  }
  if (status === 404 || normalized.includes("not_found")) {
    return createServiceError(
      `The configured Gemini model (${model}) was not found or is unavailable for this key.`,
      404,
      "MODEL_NOT_FOUND"
    );
  }
  if (status === 429 || normalized.includes("resource_exhausted") || normalized.includes("quota")) {
    return createServiceError(
      "Gemini API rate limit or quota exceeded. Please try again shortly.",
      429,
      "RATE_LIMITED"
    );
  }
  if (status === 503 || normalized.includes("service_unavailable") || normalized.includes("high demand")) {
    return createServiceError(
      "The Gemini AI service is temporarily experiencing high demand. Please retry in a moment.",
      503,
      "SERVICE_UNAVAILABLE"
    );
  }
  if (status === 504 || normalized.includes("timeout") || normalized.includes("deadline")) {
    return createServiceError(
      "The Gemini API took too long to respond. Please try again.",
      504,
      "UPSTREAM_TIMEOUT"
    );
  }

  return createServiceError(
    "Unable to get a response from the Gemini AI service right now. Please try again.",
    status,
    "GEMINI_REQUEST_FAILED"
  );
}

export async function generateFarmAnswer({ question, language, context = {} }) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.warn(`Gemini API env check: MISSING_API_KEY (model=${GEMINI_MODELS[0]}, env=${process.env.NODE_ENV || "development"})`);
    throw createServiceError(
      "Gemini API key is not configured. Please add or select GEMINI_API_KEY in Settings > Secrets.",
      500,
      "MISSING_API_KEY"
    );
  }

  const safeLanguage = ALLOWED_LANGUAGES.has(language) ? language : "English";

  const systemInstruction = [
    "You are FarmGuard AI, an agricultural assistant inside a Farmer Weather Alert application.",
    `Always reply in ${safeLanguage}.`,
    "Use simple, farmer-friendly language and bullet points when helpful.",
    "Do not invent weather data; rely only on the supplied weather context when relevant.",
    "Give practical crop, irrigation, and weather-readiness recommendations.",
    "Keep answers concise and actionable.",
    "For pesticide, fertilizer, disease, or chemical questions, recommend consulting a local agricultural expert.",
  ].join("\n");

  const input = [
    "FARM CONTEXT:",
    `Location: ${sanitizeField(context.location, 120)}`,
    `Temperature: ${sanitizeField(context.temperature, 32)}°C`,
    `Humidity: ${sanitizeField(context.humidity, 32)}%`,
    `Current Weather: ${sanitizeField(context.weather, 120)}`,
    `Rain Probability: ${sanitizeField(context.rainChance, 32)}%`,
    `Selected Crop: ${sanitizeField(context.crop, 160)}`,
    `Forecast: ${sanitizeField(context.forecast, 500)}`,
    `Existing Advisory: ${sanitizeField(context.advisory, 500)}`,
    "",
    "FARMER'S QUESTION:",
    question.trim(),
    "",
    `Answer the farmer in ${safeLanguage}.`,
  ].join("\n");

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });

  let lastError = null;
  for (let index = 0; index < GEMINI_MODELS.length; index += 1) {
    const model = GEMINI_MODELS[index];
    const hasFallback = index < GEMINI_MODELS.length - 1;

    try {
      const requestPayload = {
        model,
        system_instruction: systemInstruction,
        input,
        store: false,
      };
      if (model === "gemini-helium") {
        requestPayload.generation_config = { thinking_level: "low" };
      }

      const interaction = await ai.interactions.create(requestPayload);
      const answer = extractAnswerText(interaction);
      if (!answer) {
        console.error("Gemini returned empty output:", {
          model,
          interactionStatus: interaction?.status,
          stepCount: Array.isArray(interaction?.steps) ? interaction.steps.length : 0,
        });
        throw createServiceError(
          "Gemini returned an empty response. Please try asking again.",
          502,
          "EMPTY_RESPONSE"
        );
      }

      return answer;
    } catch (error) {
      if (error?.code === "EMPTY_RESPONSE") {
        lastError = error;
        if (hasFallback) continue;
        throw error;
      }

      const mapped = mapGeminiError(error, model);
      console.error("Gemini API error:", {
        model,
        status: mapped.status,
        code: mapped.code,
        willFallback: hasFallback && isRetryableStatus(mapped.status),
        detail: String(error?.message || "Unknown upstream error").slice(0, 240),
      });
      lastError = mapped;

      if (hasFallback && isRetryableStatus(mapped.status)) {
        continue;
      }
      throw mapped;
    }
  }

  throw lastError || createServiceError(
    "Unable to get a response from the Gemini AI service right now. Please try again.",
    502,
    "GEMINI_REQUEST_FAILED"
  );
}
