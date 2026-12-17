async function requestWeather(parameters) {
  const query = new URLSearchParams(parameters);
  const response = await fetch(`/api/weather?${query}`);
  const data = await response.json().catch(() => null);

  if (!response.ok || !data) {
    throw new Error(data?.error || "Unable to retrieve weather information.");
  }

  return data;
}

export async function getWeather(city) {
  const location = city?.trim();
  if (!location) {
    throw new Error("Please enter a city.");
  }

  return requestWeather({ kind: "current", city: location });
}

export async function getForecast(city) {
  const location = city?.trim();
  if (!location) {
    throw new Error("Please enter a city.");
  }

  return requestWeather({ kind: "forecast", city: location });
}

export async function getWeatherByCoords(lat, lon) {
  return requestWeather({
    kind: "current",
    lat: String(lat),
    lon: String(lon),
  });
}

export async function getForecastByCoords(lat, lon) {
  return requestWeather({
    kind: "forecast",
    lat: String(lat),
    lon: String(lon),
  });
}
