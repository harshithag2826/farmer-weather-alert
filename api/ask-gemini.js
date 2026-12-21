import { generateFarmAnswer } from "../lib/gemini.js";

function setSafeHeaders(res) {
  if (typeof res.setHeader === "function") {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
}

function parseRequestBody(rawBody) {
  if (typeof rawBody === "string") {
    if (!rawBody.trim()) return {};
    return JSON.parse(rawBody);
  }
  return rawBody || {};
}

export default async function handler(req, res) {
  setSafeHeaders(res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    if (typeof res.setHeader === "function") {
      res.setHeader("Allow", "POST, OPTIONS");
    }
    return res.status(405).json({
      success: false,
      code: "METHOD_NOT_ALLOWED",
      error: "Method not allowed.",
    });
  }

  let body;
  try {
    body = parseRequestBody(req.body);
  } catch {
    return res.status(400).json({
      success: false,
      code: "INVALID_JSON",
      error: "Request body must be valid JSON.",
    });
  }

  const { question, language = "English", context = {} } = body;
  if (typeof question !== "string" || !question.trim()) {
    return res.status(400).json({
      success: false,
      code: "INVALID_QUESTION",
      error: "Please enter a valid question.",
    });
  }

  if (
    question.length > 2000 ||
    typeof language !== "string" ||
    typeof context !== "object" ||
    context === null ||
    Array.isArray(context)
  ) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST",
      error: "The request is invalid or too large.",
    });
  }

  try {
    const answer = await generateFarmAnswer({
      question: question.trim(),
      language,
      context,
    });

    return res.status(200).json({
      success: true,
      answer,
      language,
    });
  } catch (error) {
    const upstreamStatus = Number(error?.status ?? error?.statusCode);
    const status = Number.isInteger(upstreamStatus) && upstreamStatus >= 400 && upstreamStatus < 600
      ? upstreamStatus
      : 502;
    const code = error?.code || "GEMINI_REQUEST_FAILED";
    const message = error?.message || "Gemini API request failed.";

    if (code !== "MISSING_API_KEY") {
      console.error("FarmGuard AI endpoint error:", { status, code });
    }

    return res.status(status).json({
      success: false,
      statusCode: status,
      code,
      error: message,
    });
  }
}
