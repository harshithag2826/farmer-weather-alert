import process from "node:process";

const API_BASE_URL = "https://api.openweathermap.org/data/2.5";

function createServiceError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getApiKey() {
  const apiKey = process.env.OPENWEATHER_API_KEY;
  if (!apiKey) {
    throw createServiceError("OpenWeather API key is not configured.", 500);
  }

  return apiKey;
}

function getLocationParameters(location) {
  if (location.city) {
    const city = String(location.city).trim();
    if (!city) {
      throw createServiceError("Please enter a city.", 400);
    }
    return { q: city };
  }

  const lat = Number(location.lat);
  const lon = Number(location.lon);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    throw createServiceError("A valid city or coordinate pair is required.", 400);
  }

  return { lat: String(lat), lon: String(lon) };
}

async function fetchOpenWeather(path, location) {
  const parameters = new URLSearchParams({
    ...getLocationParameters(location),
    appid: getApiKey(),
    units: "metric",
  });
  const response = await fetch(`${API_BASE_URL}/${path}?${parameters}`);
  const data = await response.json();

  if (!response.ok) {
    if (response.status === 404) {
      throw createServiceError("The selected location was not found.", 404);
    }
    if (response.status === 401 || response.status === 403) {
      throw createServiceError("OpenWeather rejected the configured API key.", 502);
    }
    if (response.status === 429) {
      throw createServiceError("OpenWeather is rate limited. Please try again shortly.", 429);
    }
    throw createServiceError("OpenWeather could not retrieve weather information.", 502);
  }

  return data;
}

export function getCurrentWeather(location) {
  return fetchOpenWeather("weather", location);
}

export async function getWeatherForecast(location) {
  const data = await fetchOpenWeather("forecast", location);
  if (!Array.isArray(data.list)) {
    throw createServiceError("OpenWeather returned an invalid forecast.", 502);
  }

  return {
    daily: data.list
      .filter((item, index) => index % 8 === 0)
      .slice(0, 4)
      .map((item) => ({
        dt: item.dt,
        temp: { day: item.main.temp },
        pop: item.pop || 0,
        humidity: item.main.humidity,
        weather: item.weather,
      })),
  };
}
