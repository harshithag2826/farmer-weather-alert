import process from "node:process";

const API_BASE_URL = "https://api.openweathermap.org/data/2.5";
const OPEN_METEO_WEATHER_URL = "https://api.open-meteo.com/v1/forecast";
const OPEN_METEO_GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";

const CITY_SEARCH_ALIASES = {
  bangalore: "Bengaluru",
  mysore: "Mysuru",
  hubli: "Hubballi",
  mangalore: "Mangaluru",
  shimoga: "Shivamogga",
  tumkur: "Tumakuru",
  gulbarga: "Kalaburagi",
  belgaum: "Belagavi",
  bellary: "Ballari",
  trivandrum: "Thiruvananthapuram",
  cochin: "Kochi",
  bombay: "Mumbai",
  calcutta: "Kolkata",
  madras: "Chennai",
};

function createServiceError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getApiKey() {
  const apiKey = process.env.OPENWEATHER_API_KEY?.trim();
  return apiKey || "";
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

function describeWmoCode(code) {
  if (code === 0) return "clear sky";
  if (code === 1) return "few clouds";
  if (code === 2) return "scattered clouds";
  if (code === 3) return "overcast clouds";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if (code === 61 || code === 66) return "light rain";
  if (code === 63) return "moderate rain";
  if (code === 65 || code === 67) return "heavy intensity rain";
  if (code >= 71 && code <= 77) return "snow";
  if (code >= 80 && code <= 82) return "shower rain";
  if (code >= 85 && code <= 86) return "snow";
  if (code >= 95 && code <= 99) return "thunderstorm";
  return "scattered clouds";
}

async function resolveCoordinates(location) {
  if (location.city) {
    const rawCity = String(location.city).trim();
    if (!rawCity) {
      throw createServiceError("Please enter a city.", 400);
    }

    const searchName = CITY_SEARCH_ALIASES[rawCity.toLowerCase()] || rawCity;
    const params = new URLSearchParams({
      name: searchName,
      count: "5",
      format: "json",
    });

    const response = await fetch(`${OPEN_METEO_GEOCODE_URL}?${params}`);
    if (!response.ok) {
      throw createServiceError("Unable to look up the selected city.", 502);
    }

    const data = await response.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    if (results.length === 0) {
      throw createServiceError("The selected location was not found.", 404);
    }

    const bestMatch = [...results].sort(
      (a, b) => (b.population || 0) - (a.population || 0)
    )[0];

    return {
      lat: bestMatch.latitude,
      lon: bestMatch.longitude,
      name: rawCity,
    };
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

  return {
    lat,
    lon,
    name: "Current Location",
  };
}

async function fetchOpenMeteo(location) {
  const resolved = await resolveCoordinates(location);
  const params = new URLSearchParams({
    latitude: String(resolved.lat),
    longitude: String(resolved.lon),
    current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
    daily:
      "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code,relative_humidity_2m_mean",
    wind_speed_unit: "ms",
    timezone: "auto",
    forecast_days: "4",
  });

  const response = await fetch(`${OPEN_METEO_WEATHER_URL}?${params}`);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw createServiceError("Unable to retrieve weather information.", 502);
  }

  return { resolved, data };
}

async function getCurrentWeatherFromOpenMeteo(location) {
  const { resolved, data } = await fetchOpenMeteo(location);
  const current = data.current;
  if (!current) {
    throw createServiceError("Weather service returned incomplete data.", 502);
  }

  return {
    name: resolved.name,
    coord: { lat: resolved.lat, lon: resolved.lon },
    main: {
      temp: current.temperature_2m,
      humidity: current.relative_humidity_2m ?? 0,
    },
    wind: {
      speed: current.wind_speed_10m ?? 0,
    },
    weather: [
      {
        description: describeWmoCode(current.weather_code),
      },
    ],
  };
}

async function getForecastFromOpenMeteo(location) {
  const { data } = await fetchOpenMeteo(location);
  const daily = data.daily;
  if (!daily || !Array.isArray(daily.time)) {
    throw createServiceError("Weather service returned an invalid forecast.", 502);
  }

  return {
    daily: daily.time.slice(0, 4).map((dateStr, index) => {
      const maxTemp = daily.temperature_2m_max?.[index] ?? 0;
      const minTemp = daily.temperature_2m_min?.[index] ?? maxTemp;
      return {
        dt: Math.floor(new Date(`${dateStr}T12:00:00Z`).getTime() / 1000),
        temp: { day: (maxTemp + minTemp) / 2 },
        pop: (daily.precipitation_probability_max?.[index] ?? 0) / 100,
        humidity: daily.relative_humidity_2m_mean?.[index] ?? 0,
        weather: [
          {
            description: describeWmoCode(daily.weather_code?.[index]),
          },
        ],
      };
    }),
  };
}

async function fetchOpenWeather(path, location, apiKey) {
  const parameters = new URLSearchParams({
    ...getLocationParameters(location),
    appid: apiKey,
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

export async function getCurrentWeather(location) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return getCurrentWeatherFromOpenMeteo(location);
  }
  return fetchOpenWeather("weather", location, apiKey);
}

export async function getWeatherForecast(location) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return getForecastFromOpenMeteo(location);
  }

  const data = await fetchOpenWeather("forecast", location, apiKey);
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
