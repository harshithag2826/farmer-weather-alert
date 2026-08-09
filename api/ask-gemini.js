export default async function handler(req, res) {
  // CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  // Preflight
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // POST only
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed",
    });
  }

  try {
    // Check API key
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      console.error("GEMINI_API_KEY is missing");

      return res.status(500).json({
        success: false,
        error: "Gemini API key is not configured.",
      });
    }

    const {
      question,
      language = "English",
      context = {},
    } = req.body || {};

    if (!question || typeof question !== "string") {
      return res.status(400).json({
        success: false,
        error: "Please enter a valid question.",
      });
    }

    const location = context.location || "Not provided";
    const temperature = context.temperature ?? "Not provided";
    const humidity = context.humidity ?? "Not provided";
    const weather = context.weather || "Not provided";
    const rainChance = context.rainChance ?? "Not provided";
    const crop = context.crop || "Not selected";
    const forecast = context.forecast || "Not provided";
    const advisory = context.advisory || "Not provided";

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

Location: ${location}
Temperature: ${temperature}°C
Humidity: ${humidity}%
Current Weather: ${weather}
Rain Probability: ${rainChance}%
Selected Crop: ${crop}
Forecast: ${forecast}
Existing Advisory: ${advisory}

FARMER'S QUESTION:
${question}

Answer the farmer in ${language}.
`;

    /*
     * Use Gemini REST API directly.
     * This avoids SDK/model compatibility problems.
     */
    const model = "gemini-3.1-flash-lite";

    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: prompt,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 600,
          },
        }),
      }
    );

    const data = await geminiResponse.json();

    if (!geminiResponse.ok) {
      console.error("Gemini API error:", data);

      return res.status(geminiResponse.status).json({
        success: false,
        error:
          data?.error?.message ||
          "Gemini API request failed.",
      });
    }

    const answer =
      data?.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || "")
        .join("")
        .trim();

    if (!answer) {
      console.error("Empty Gemini response:", data);

      return res.status(500).json({
        success: false,
        error: "Gemini returned an empty response.",
      });
    }

    return res.status(200).json({
      success: true,
      answer,
      language,
    });
  } catch (error) {
    console.error("FarmGuard AI error:", error);

    return res.status(500).json({
      success: false,
      error: error.message || "Unable to connect to FarmGuard AI.",
    });
  }
}