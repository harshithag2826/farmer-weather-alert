const API_KEY = import.meta.env.VITE_WEATHER_API_KEY;

console.log(API_KEY);

const fallbackCurrentWeather = (city) => ({
  name: city,
  main: { temp: 28, humidity: 68 },
  weather: [{ description: "few clouds" }],
  coord: { lat: 12.97, lon: 77.59 },
  cod: 200
});

const fallbackForecast = () => ({
  daily: [
    { temp: { day: 28 }, pop: 0.2, weather: [{ description: "few clouds" }] },
    { temp: { day: 27 }, pop: 0.4, weather: [{ description: "light rain" }] },
    { temp: { day: 29 }, pop: 0.3, weather: [{ description: "clear sky" }] },
    { temp: { day: 30 }, pop: 0.2, weather: [{ description: "sunny" }] }
  ]
});


export async function getWeather(city) {
  if (!API_KEY) {
    return fallbackCurrentWeather(city);
  }

  const response = await fetch(
    `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${API_KEY}&units=metric`
  );

  const data = await response.json();
  if (!response.ok) {
  console.log("Weather API Error:", data);
  return fallbackCurrentWeather(city);
}
  return data;
}


export async function getForecast(city) {
  if (!API_KEY) {
    return fallbackForecast();
  }

  const response = await fetch(
    `https://api.openweathermap.org/data/2.5/forecast?q=${city}&appid=${API_KEY}&units=metric`
  );

  const data = await response.json();

  if (!data.list) {
    console.log("Forecast API Error:", data);
    return fallbackForecast();
  }

  return {
  daily: data.list
    .filter((item, index) => index % 8 === 0)
    .slice(0, 4)
    .map(item => ({
      dt: item.dt,
      temp: {
        day: item.main.temp
      },
      pop: item.pop || 0,
      humidity: item.main.humidity,
      weather: item.weather
    }))
};
}
export async function getWeatherByCoords(lat, lon) {
  const response = await fetch(
    `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`
  );

  const data = await response.json();
  return data;
}

export async function getForecastByCoords(lat, lon) {
  const response = await fetch(
    `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`
  );

  const data = await response.json();

  return {
    daily: data.list
      .filter((item, index) => index % 8 === 0)
      .slice(0, 4)
      .map((item) => ({
        dt: item.dt,
        temp: {
          day: item.main.temp,
        },
        pop: item.pop || 0,
        humidity: item.main.humidity,
        weather: item.weather,
      })),
  };
}