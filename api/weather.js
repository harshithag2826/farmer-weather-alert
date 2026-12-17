import {
  getCurrentWeather,
  getWeatherForecast,
} from "../lib/openweather.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed.",
    });
  }

  const { kind = "current", city, lat, lon } = req.query || {};
  if (!["current", "forecast"].includes(kind)) {
    return res.status(400).json({
      success: false,
      error: "Unsupported weather request.",
    });
  }

  if ((lat === undefined) !== (lon === undefined) || (city && lat !== undefined)) {
    return res.status(400).json({
      success: false,
      error: "Provide either a city or both coordinates.",
    });
  }

  const location = city ? { city } : { lat, lon };

  try {
    const result = kind === "forecast"
      ? await getWeatherForecast(location)
      : await getCurrentWeather(location);
    return res.status(200).json(result);
  } catch (error) {
    return res.status(error.status || 502).json({
      success: false,
      error: error.message || "Unable to retrieve weather information.",
    });
  }
}
