import { GoogleGenAI } from "@google/genai";
import process from "node:process";

const GEMINI_MODEL = "gemini-4-hydrogen";

export async function generateFarmAnswer({ question, language, context }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const error = new Error("Gemini API key is not configured.");
    error.status = 500;
    throw error;
  }

  const prompt = `
You are FarmGuard AI, an agricultural assistant inside a Farmer Weather Alert application.

Help farmers make simple and practical decisions using the available weather and crop information.

IMPORTANT:
- Reply in ${language}.
- Use simple farmer-friendly language.
- Do not invent weather information.
- Use the supplied weather information whenever relevant.
- Give practical recommendations.
- Keep answers concise and useful.
- Use bullet points when appropriate.
- For pesticide, fertilizer, disease, or chemical questions, recommend consulting a local agricultural expert when appropriate.

FARM CONTEXT:
Location: ${context.location || "Not provided"}
Temperature: ${context.temperature ?? "Not provided"}°C
Humidity: ${context.humidity ?? "Not provided"}%
Current Weather: ${context.weather || "Not provided"}
Rain Probability: ${context.rainChance ?? "Not provided"}%
Selected Crop: ${context.crop || "Not selected"}
Forecast: ${context.forecast || "Not provided"}
Existing Advisory: ${context.advisory || "Not provided"}

FARMER'S QUESTION:
${question}

Answer the farmer in ${language}.
`;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
    });
    const answer = interaction.output_text?.trim();

    if (!answer) {
      throw new Error("Gemini returned an empty response.");
    }

    return answer;
  } catch (error) {
    const status = Number(error?.status ?? error?.statusCode);
    const responseBody = error?.body ?? error?.responseBody;
    const message = error?.message || (
      typeof responseBody === "string"
        ? responseBody
        : responseBody
          ? JSON.stringify(responseBody)
          : "Gemini API request failed."
    );
    console.error("Gemini API full response:", {
      status: Number.isInteger(status) ? status : undefined,
      message,
      body: responseBody,
      error,
    });

    const serviceError = new Error(
      message
    );
    serviceError.status = Number.isInteger(status) && status >= 400 && status < 600
      ? status
      : 502;
    if (responseBody !== undefined) {
      serviceError.body = responseBody;
    }
    throw serviceError;
  }
}
