import { generateFarmAnswer } from "../lib/gemini.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed.",
    });
  }

  const { question, language = "English", context = {} } = req.body || {};
  if (typeof question !== "string" || !question.trim()) {
    return res.status(400).json({
      success: false,
      error: "Please enter a valid question.",
    });
  }

  if (question.length > 2000 || typeof context !== "object" || context === null || Array.isArray(context)) {
    return res.status(400).json({
      success: false,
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
    const message = error?.message || "Gemini API request failed.";
    const body = error?.body;
    console.error("FarmGuard AI full response:", {
      status,
      message,
      body,
      error,
    });
    return res.status(status).json({
      success: false,
      statusCode: status,
      error: message,
      ...(body === undefined ? {} : { body }),
    });
  }
}
