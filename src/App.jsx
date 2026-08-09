import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import {
  getForecast,
  getWeather,
  getWeatherByCoords,
  getForecastByCoords,
} from "./services/weather";

import {
  getLocalizedCityName,
  getCanonicalCityName,
} from "./utils/cityTranslations";
import { Analytics } from "@vercel/analytics/react";

const getWeatherDescriptionKey = (description = "") => {
  const normalized = description.toLowerCase();

  if (normalized.includes("clear")) return "weatherDescriptions.clearSky";
  if (normalized.includes("few clouds")) return "weatherDescriptions.fewClouds";
  if (normalized.includes("scattered clouds")) return "weatherDescriptions.scatteredClouds";
  if (normalized.includes("broken clouds")) return "weatherDescriptions.brokenClouds";
  if (normalized.includes("overcast")) return "weatherDescriptions.overcastClouds";
  if (normalized.includes("light rain")) return "weatherDescriptions.lightRain";
  if (normalized.includes("moderate rain")) return "weatherDescriptions.moderateRain";
  if (normalized.includes("heavy rain") || normalized.includes("heavy intensity rain")) return "weatherDescriptions.heavyRain";
  if (normalized.includes("thunderstorm")) return "weatherDescriptions.thunderstorm";
  if (normalized.includes("mist")) return "weatherDescriptions.mist";
  if (normalized.includes("fog")) return "weatherDescriptions.fog";
  if (normalized.includes("haze")) return "weatherDescriptions.haze";
  if (normalized.includes("smoke")) return "weatherDescriptions.smoke";
  if (normalized.includes("dust")) return "weatherDescriptions.dust";
  if (normalized.includes("snow")) return "weatherDescriptions.snow";
  if (normalized.includes("drizzle")) return "weatherDescriptions.drizzle";
  if (normalized.includes("shower")) return "weatherDescriptions.showerRain";

  return "weatherDescriptions.unknown";
};

function App() {
  const { t, i18n } = useTranslation();
  const [city, setCity] = useState("Bangalore");
  const [query, setQuery] = useState("Bangalore");
  const [darkMode, setDarkMode] = useState(false);
  const [weather, setWeather] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [favorites, setFavorites] = useState(
    JSON.parse(localStorage.getItem("favorites")) || []
  );
  const [showFavorites, setShowFavorites] = useState(false);
  const [lastUpdated, setLastUpdated] = useState("");
  const [aiQuestion, setAiQuestion] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [chatHistory, setChatHistory] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isLocationListening, setIsLocationListening] = useState(false);
  const defaultApiBaseUrl = import.meta.env.DEV ? "http://localhost:3002" : "";
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || defaultApiBaseUrl;
  const aiEndpoint = `${apiBaseUrl.replace(/\/$/, "")}/api/ask-gemini`;


  const detectLocation = () => {
  if (!navigator.geolocation) {
    alert(t("favorites.geolocationNotSupportedBrowser"));
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const { latitude, longitude } = position.coords;

      try {
        const weatherData = await getWeatherByCoords(latitude, longitude);
        setWeather(weatherData);
        setLastUpdated(new Date().toLocaleTimeString());

        const forecastData = await getForecastByCoords(latitude, longitude);
        setForecast(forecastData);

        const canonicalCity = getCanonicalCityName(weatherData.name || city) || "Bangalore";
        setCity(canonicalCity);
        setQuery(canonicalCity);

        localStorage.setItem(
          "farmerLocation",
          JSON.stringify({ latitude, longitude })
        );
      } catch (err) {
        console.error(err);
      }
    },
    () => {
      alert(t("favorites.unableToGetLocation"));
    }
  );
};
  useEffect(() => {
    let cancelled = false;

    const loadWeather = async () => {
      setLoading(true);

      try {
        const weatherData = await getWeather(city);
        if (cancelled) return;

        setWeather(weatherData);
        setLastUpdated(new Date().toLocaleTimeString());

       const forecastData = await getForecast(city);

        if (!cancelled) {
        setForecast(forecastData);
        console.log("Forecast data:", forecastData);
        } else if (!cancelled) {
          setForecast(null);
        }
      } catch (error) {
        console.error(error);
        if (!cancelled) {
          setForecast(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadWeather();

    return () => {
      cancelled = true;
    };
  }, [city]);

  const changeLanguage = (lang) => {
    i18n.changeLanguage(lang);
  };

  const toggleDarkMode = () => {
    setDarkMode((value) => !value);
  };
  const addFavorite = () => {
  const canonicalCity = getCanonicalCityName(city) || city;
  if (!favorites.includes(canonicalCity)) {
    const updatedFavorites = [...favorites, canonicalCity];
    setFavorites(updatedFavorites);
    localStorage.setItem(
      "favorites",
      JSON.stringify(updatedFavorites)
    );
  }
};
  const useCurrentLocation = () => {
  if (!navigator.geolocation) {
    alert(t("favorites.geolocationNotSupported"));
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const { latitude, longitude } = position.coords;

      const weatherData = await getWeatherByCoords(latitude, longitude);
      const forecastData = await getForecastByCoords(latitude, longitude);

      setWeather(weatherData);
      setForecast(forecastData);
      const canonicalCity = getCanonicalCityName(weatherData.name || city) || "Bangalore";
      setCity(canonicalCity);
      setQuery(canonicalCity);
    },
    () => {
      alert(t("favorites.unableToGetLocation"));
    }
  );
};
const startVoiceSearch = () => {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    alert(t("favorites.voiceNotSupported"));
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = "en-US";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  // Start showing "Listening..."
  setIsLocationListening(true);

  recognition.onresult = (event) => {
    const spokenCity = event.results[0][0].transcript;

    setQuery(spokenCity);
    setCity(spokenCity);

    // Stop showing "Listening..."
    setIsLocationListening(false);
  };

  recognition.onerror = (event) => {
    console.error("Location voice error:", event.error);
    setIsLocationListening(false);
  };

  recognition.onend = () => {
    setIsLocationListening(false);
  };

  recognition.start();
};
  const weatherDescription = weather
    ? `${t(getWeatherDescriptionKey(weather?.weather?.[0]?.description || ""))}, ${t("weather.humidityLabel", {
        value: weather?.main?.humidity ?? 0
      })}`
    : t("weather.fetching");

  const weatherTemperature = weather ? `${Math.round(weather.main.temp)}°C` : t("weather.loading");
  const locationName = weather?.name || city;
  
  const displayLocationName = getLocalizedCityName(getCanonicalCityName(locationName || city), i18n.language);
  const todayForecast = forecast?.daily?.[0];
  const rainChance = Math.round((todayForecast?.pop ?? 0.25) * 100);
  const windSpeed = weather?.wind?.speed ? `${Math.round(weather.wind.speed)} km/h` : "—";

  const forecastCards = (forecast?.daily || []).map((item, index) => {
    const labels = [
      t("forecastDays.today.day"),
      t("forecastDays.tomorrow.day"),
      t("forecastDays.wed.day"),
      t("forecastDays.thu.day")
    ];

    return {
      day: labels[index] ?? t("forecastDays.today.day"),
      outlook: t(getWeatherDescriptionKey(item?.weather?.[0]?.description || "")),
      temp: `${Math.round(item?.temp?.day ?? 0)}°C`,
      rain: `${Math.round((item?.pop ?? 0) * 100)}%`
    };
  });

  const alerts = [];

if (rainChance > 50) {
  alerts.push({
  title: `⚠️ ${t("alertsItems.heavyRain.title")}`,
  detail: t("alertsItems.heavyRain.detail"),
});
}

if ((weather?.main?.temp ?? 0) > 30) {
  alerts.push({
    title: `☀️ ${t("alertsItems.heat.title")}`,
detail: t("alertsItems.heat.detail"),
    tone: darkMode ? "bg-orange-500/15 text-orange-200" : "bg-orange-100 text-orange-800"
  });
}

if ((weather?.wind?.speed ?? 0) > 5) {
  alerts.push({
    title: `💨 ${t("alertsItems.wind.title")}`,
detail: t("alertsItems.wind.detail"),
    tone: darkMode ? "bg-rose-500/15 text-rose-200" : "bg-rose-100 text-rose-800"
  });
}
if (alerts.length === 0) {
  alerts.push({
    title: `✅ ${t("alertsItems.normal.title")}`,
detail: t("alertsItems.normal.detail"),
    tone: darkMode
      ? "bg-emerald-500/15 text-emerald-200"
      : "bg-emerald-100 text-emerald-800"
  });
}
  const insights = [
    {
      title: t("insights.rain.title"),
      value: `${rainChance}%`,
      detail: t("insights.rain.detail", { value: rainChance }),
      tone: darkMode ? "bg-sky-500/15 text-sky-200" : "bg-sky-50 text-sky-700"
    },
    {
      title: t("insights.water.title"),
      value: weather?.main?.humidity > 70 ? t("insights.water.valueHigh") : t("insights.water.valueLow"),
      detail: t("insights.water.detail"),
      tone: darkMode ? "bg-emerald-500/15 text-emerald-200" : "bg-emerald-50 text-emerald-700"
    },
    {
      title: t("insights.pest.title"),
      value: `${windSpeed}`,
      detail: t("insights.pest.detail"),
      tone: darkMode ? "bg-violet-500/15 text-violet-200" : "bg-violet-50 text-violet-700"
    }
  ];

  const cropTips =
  weather?.main?.humidity > 70
    ? [
        {
          crop: t("cropTips.rice.crop"),
          advice: t("cropTips.rice.advice")
        },
        {
          crop: t("cropTips.sugarcane.crop"),
          advice: t("cropTips.sugarcane.advice")
        }
      ]
    : [
        {
          crop: t("cropTips.millets.crop"),
          advice: t("cropTips.millets.advice")
        },
        {
          crop: t("cropTips.groundnut.crop"),
          advice: t("cropTips.groundnut.advice")
        }
      ];

  const ecoTips =
  rainChance > 60
    ? [
        t("ecoTips.rain1"),
        t("ecoTips.rain2"),
        t("ecoTips.rain3")
      ]
    : weather?.main?.temp > 35
    ? [
        t("ecoTips.heat1"),
        t("ecoTips.heat2"),
        t("ecoTips.heat3")
      ]
    : [
        t("ecoTips.normal1"),
        t("ecoTips.normal2"),
        t("ecoTips.normal3")
      ];
      const startAIListening = () => {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    setAiError(t("aiAssistant.errors.voiceNotSupported"));
    return;
  }

  const recognition = new SpeechRecognition();

  const speechLanguages = {
    en: "en-IN",
    hi: "hi-IN",
    kn: "kn-IN",
    te: "te-IN",
    ta: "ta-IN",
    ml: "ml-IN",
  };

  recognition.lang = speechLanguages[i18n.language] || "en-IN";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  setIsListening(true);
  setAiError("");

  recognition.start();

  recognition.onresult = (event) => {
    const spokenText = event.results[0][0].transcript;

    setAiQuestion((current) =>
      current ? `${current} ${spokenText}` : spokenText
    );

    setIsListening(false);
  };

  recognition.onerror = (event) => {
    console.error("AI voice error:", event.error);
    setIsListening(false);

    if (event.error === "not-allowed") {
      setAiError(t("aiAssistant.errors.micPermission"));
    } else {
      setAiError(t("aiAssistant.errors.unableToHear"));
    }
  };

  recognition.onend = () => {
    setIsListening(false);
  };
};
const askFarmAI = async () => {
  const question = aiQuestion.trim();
  if (!question) return;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000);

  setAiLoading(true);
  setAiError("");
  setChatHistory((current) => [
    ...current,
    { role: "user", text: question },
  ]);
  setAiQuestion("");

  try {
    const selectedLanguage =
      i18n.language === "kn"
        ? "Kannada"
        : i18n.language === "hi"
        ? "Hindi"
        : i18n.language === "te"
        ? "Telugu"
        : i18n.language === "ta"
        ? "Tamil"
        : i18n.language === "ml"
        ? "Malayalam"
        : "English";

    const context = {
      location: displayLocationName,
      temperature: weather?.main?.temp,
      humidity: weather?.main?.humidity,
      weather: weather?.weather?.[0]?.description,
      rainChance,
      crop: cropTips.map((item) => item.crop).join(", "),
      forecast: forecastCards
        .map(
          (item) =>
            `${item.day}: ${item.outlook}, ${item.temp}, rain ${item.rain}`
        )
        .join(" | "),
      advisory: alerts
        .map((item) => `${item.title}: ${item.detail}`)
        .join(" | "),
    };

    const response = await fetch(aiEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        question,
        language: selectedLanguage,
        context,
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);
    clearTimeout(timeoutId);

    if (!response.ok || !data || !data.success) {
      const message =
        data?.error ||
        (response.status === 401
          ? t("aiAssistant.errors.missingApiKey")
          : response.status === 429
          ? t("aiAssistant.errors.rateLimit")
          : response.status === 504
          ? t("aiAssistant.errors.timeout")
          : t("aiAssistant.errors.unable"));

      throw new Error(message);
    }

    setChatHistory((current) => [
      ...current,
      { role: "assistant", text: data.answer.trim() },
    ]);
  } catch (error) {
    console.error("AI Farm Assistant error:", error);
    const safeMessage =
      error.name === "AbortError"
        ? t("aiAssistant.errors.timeout")
        : error.message || t("aiAssistant.errors.connection");
    setAiError(safeMessage);
  } finally {
    clearTimeout(timeoutId);
    setAiLoading(false);
  }
};
  const selectCity = (value = "Bangalore") => {
    const canonicalCity = getCanonicalCityName(value) || "Bangalore";
    setCity(canonicalCity);
    setQuery(canonicalCity);
    setShowFavorites(false);
  };

  return (
    <div className={darkMode ? "min-h-screen bg-slate-950 text-slate-100" : "min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(132,204,22,0.16),_transparent_30%),linear-gradient(135deg,_#f8fff4_0%,_#eef7e8_50%,_#fefce8_100%)] text-slate-800"}>
      <Analytics />
      <header className="relative z-50 mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.35em] text-emerald-700">{t("siteTitle")}</p>
          <h1 className={darkMode ? "text-2xl font-bold text-white sm:text-3xl" : "text-2xl font-bold text-slate-900 sm:text-3xl"}>{t("title")}</h1>
        </div>
        <nav className="flex flex-wrap items-center gap-3 text-sm font-medium">
          <a className={darkMode ? "rounded-full bg-slate-800 px-4 py-2 shadow-sm" : "rounded-full bg-white/80 px-4 py-2 shadow-sm"} href="#forecast">{t("nav.forecast")}</a>
          <a className={darkMode ? "rounded-full bg-slate-800 px-4 py-2 shadow-sm" : "rounded-full bg-white/80 px-4 py-2 shadow-sm"} href="#alerts">{t("nav.alerts")}</a>
          <a className={darkMode ? "rounded-full bg-slate-800 px-4 py-2 shadow-sm" : "rounded-full bg-white/80 px-4 py-2 shadow-sm"} href="#tips">{t("nav.eco")}</a>
          <button
            type="button"
            onClick={toggleDarkMode}
            className={darkMode ? "rounded-full bg-slate-800 px-4 py-2 shadow-sm" : "rounded-full bg-white px-4 py-2 shadow-sm"}
          >
            {darkMode ? t("theme.dark") : t("theme.light")}
          </button>
          <div className="relative z-50">
  <button
    type="button"
    onClick={() => setShowFavorites(!showFavorites)}
    className={
      darkMode
        ? "rounded-full bg-slate-800 px-4 py-2 shadow-sm"
        : "rounded-full bg-white px-4 py-2 shadow-sm"
    }
  >
    ⭐ {t("favorites.title")}
  </button>

  {showFavorites && (
    <div
      className={
        darkMode
          ? "absolute right-0 z-50 mt-2 w-48 rounded-xl border border-slate-700 bg-slate-800 p-3 shadow-xl"
          : "absolute right-0 z-50 mt-2 w-48 rounded-xl border border-gray-200 bg-white p-3 shadow-xl"
      }
    >
      {favorites.length === 0 ? (
        <div>
          <p className="text-sm">{t("favorites.empty")}</p>
          <p className="mt-1 text-xs text-slate-500">{t("favorites.emptyDetail")}</p>
        </div>
      ) : (
        favorites.map((place) => (
          <button
            key={place}
            type="button"
            onClick={() => selectCity(place)}
            className="block w-full rounded-lg px-3 py-2 text-left hover:bg-emerald-100"
          >
            📍 {getLocalizedCityName(place, i18n.language)}
          </button>
        ))
      )}
    </div>
  )}
</div>
          <select
            aria-label={t("language.label")}
            onChange={(e) => changeLanguage(e.target.value)}
            className={darkMode ? "rounded-full bg-slate-800 px-4 py-2 shadow-sm" : "rounded-full bg-white px-4 py-2 shadow-sm"}
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="kn">ಕನ್ನಡ</option>
            <option value="te">తెలుగు</option>
            <option value="ta">தமிழ்</option>
            <option value="ml">മലയാളം</option>
          </select>
        </nav>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 pb-10 sm:px-6 lg:px-8">
        <section className={darkMode ? "rounded-[2rem] border border-slate-700 bg-slate-900/80 p-6 shadow-xl shadow-slate-950/40 backdrop-blur sm:p-8 lg:p-10" : "rounded-[2rem] border border-emerald-100 bg-white/80 p-6 shadow-xl shadow-emerald-100/70 backdrop-blur sm:p-8 lg:p-10"}>
          <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div className="mb-4 inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">
                🌾 {t("outlook")}
              </div>
              <h2 className={darkMode ? "text-3xl font-bold tracking-tight text-white sm:text-4xl" : "text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl"}>
                {t("hero.heading")}
              </h2>
              <p className={darkMode ? "mt-4 text-lg text-slate-300" : "mt-4 text-lg text-slate-600"}>{t("hero.description")}</p>
              <div className={darkMode ? "mt-5 flex flex-col gap-3 rounded-2xl border border-slate-700 bg-slate-800/70 p-4 sm:flex-row sm:items-center sm:justify-between" : "mt-5 flex flex-col gap-3 rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"}>
                <div>
                  <p className={darkMode ? "text-sm font-semibold uppercase tracking-[0.2em] text-emerald-300" : "text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700"}>{t("summary.label")}</p>
                  <p className={darkMode ? "mt-1 text-sm text-slate-300" : "mt-1 text-sm text-slate-700"}>{t("summary.text", { city: displayLocationName, value: rainChance })}</p>
                </div>
                <div className="flex gap-2 flex-wrap">
  <input
    value={getLocalizedCityName(query, i18n.language)}
    onChange={(event) => setQuery(event.target.value)}
    placeholder={t("search.placeholder")}
    className={
      darkMode
        ? "rounded-full border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white outline-none"
        : "rounded-full border border-emerald-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
    }
  />

  <button
    type="button"
    onClick={() => selectCity(query.trim() || "Bangalore")}
    className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
  >
    {t("search.button")}
  </button>

  <button
    type="button"
    onClick={useCurrentLocation}
    className="rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
  >
    📍 {t("favorites.useLocation")}
  </button>
  <button
  type="button"
  onClick={startVoiceSearch}
  disabled={isLocationListening}
  className={
    isLocationListening
      ? "rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white animate-pulse"
      : "rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white"
  }
>
  {isLocationListening ? "🎙️ Listening..." : `🎤 ${t("favorites.voice")}`}
</button>
<button
  type="button"
  onClick={addFavorite}
  className="rounded-full bg-yellow-500 px-4 py-2 text-sm font-semibold text-white"
>
  ⭐ {t("favorites.add")}
</button>
</div>
              </div>
            </div>
            <div className="rounded-3xl bg-emerald-600 p-6 text-white shadow-lg">
              <p className="text-sm uppercase tracking-[0.3em] text-emerald-100">{t("weather.statusLabel")}</p>
              <p className="mt-3 text-5xl font-semibold">{loading ? t("weather.fetching") : weatherTemperature}</p>
              <p className="mt-2 text-lg">{weatherDescription}</p>
              {lastUpdated && (
  <p className="mt-2 text-sm text-emerald-100">
    ⏰ {t("favorites.lastUpdated")} {lastUpdated}
  </p>
)}
            </div>
          </div>
        </section>

        <section id="forecast" className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className={darkMode ? "rounded-[2rem] border border-slate-700 bg-slate-900/80 p-6 shadow-md" : "rounded-[2rem] border border-slate-200 bg-white p-6 shadow-md"}>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className={darkMode ? "text-sm font-semibold uppercase tracking-[0.3em] text-slate-400" : "text-sm font-semibold uppercase tracking-[0.3em] text-slate-500"}>{t("forecastSection.label")}</p>
                <h3 className={darkMode ? "text-2xl font-semibold text-white" : "text-2xl font-semibold text-slate-900"}>{t("forecastSection.title")}</h3>
              </div>
              <div className={darkMode ? "rounded-full bg-sky-500/15 px-3 py-1 text-sm font-medium text-sky-200" : "rounded-full bg-sky-100 px-3 py-1 text-sm font-medium text-sky-700"}>🌦️ {t("forecastSection.lightBreeze")}</div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {forecastCards.map((item) => (
                <div key={item.day} className={darkMode ? "rounded-2xl border border-slate-700 bg-slate-800/80 p-4" : "rounded-2xl border border-slate-100 bg-slate-50 p-4"}>
                  <p className={darkMode ? "font-semibold text-white" : "font-semibold text-slate-900"}>{item.day}</p>
                  <p className={darkMode ? "mt-1 text-sm text-slate-400" : "mt-1 text-sm text-slate-600"}>{item.outlook}</p>
                  <div className="mt-3 flex items-end justify-between">
                    <p className={darkMode ? "text-xl font-semibold text-white" : "text-xl font-semibold text-slate-900"}>{item.temp}</p>
                    <p className={darkMode ? "text-sm text-slate-400" : "text-sm text-slate-500"}>{t("forecastSection.rain")} {item.rain}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={darkMode ? "rounded-[2rem] border border-slate-700 bg-slate-900/80 p-6 shadow-md" : "rounded-[2rem] border border-slate-200 bg-white p-6 shadow-md"}>
            <p className={darkMode ? "text-sm font-semibold uppercase tracking-[0.3em] text-slate-400" : "text-sm font-semibold uppercase tracking-[0.3em] text-slate-500"}>{t("guidanceSection.label")}</p>
            <h3 className={darkMode ? "mt-1 text-2xl font-semibold text-white" : "mt-1 text-2xl font-semibold text-slate-900"}>{t("guidanceSection.title")}</h3>
            <div className="mt-4 grid gap-3">
              {insights.map((insight) => (
                <div key={insight.title} className={`rounded-2xl p-4 ${insight.tone}`}>
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold">{insight.title}</p>
                    <p className="text-lg font-semibold">{insight.value}</p>
                  </div>
                  <p className="mt-1 text-sm">{insight.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <div id="alerts" className={darkMode ? "rounded-[2rem] border border-slate-700 bg-slate-900/80 p-6 shadow-md" : "rounded-[2rem] border border-slate-200 bg-white p-6 shadow-md"}>
            <p className={darkMode ? "text-sm font-semibold uppercase tracking-[0.3em] text-slate-400" : "text-sm font-semibold uppercase tracking-[0.3em] text-slate-500"}>{t("alertsSection.label")}</p>
            <h3 className={darkMode ? "text-2xl font-semibold text-white" : "text-2xl font-semibold text-slate-900"}>{t("alertsSection.title")}</h3>
            <div className="mt-4 space-y-3">
              {alerts.map((alert) => (
                <div key={alert.title} className={`rounded-2xl p-4 ${alert.tone}`}>
                  <p className="font-semibold">{alert.title}</p>
                  <p className="mt-1 text-sm">{alert.detail}</p>
                </div>
              ))}
            </div>
          </div>

          <div className={darkMode ? "rounded-[2rem] border border-slate-700 bg-slate-900/80 p-6 shadow-md" : "rounded-[2rem] border border-slate-200 bg-white p-6 shadow-md"}>
            <div className="flex items-center justify-between">
              <div>
                <p className={darkMode ? "text-sm font-semibold uppercase tracking-[0.3em] text-slate-400" : "text-sm font-semibold uppercase tracking-[0.3em] text-slate-500"}>{t("recommendationsSection.label")}</p>
                <h3 className={darkMode ? "mt-1 text-2xl font-semibold text-white" : "mt-1 text-2xl font-semibold text-slate-900"}>{t("recommendations")}</h3>
              </div>
              <div className={darkMode ? "rounded-full bg-emerald-500/15 px-3 py-1 text-sm font-medium text-emerald-200" : "rounded-full bg-emerald-100 px-3 py-1 text-sm font-medium text-emerald-700"}>🌱</div>
            </div>
            <div className="mt-4 space-y-3">
              {cropTips.map((crop) => (
                <div key={crop.crop} className={darkMode ? "rounded-2xl border border-slate-700 bg-slate-800/80 p-4" : "rounded-2xl border border-emerald-100 bg-emerald-50 p-4"}>
                  <p className={darkMode ? "font-semibold text-white" : "font-semibold text-emerald-900"}>{crop.crop}</p>
                  <p className={darkMode ? "mt-1 text-sm text-slate-300" : "mt-1 text-sm text-emerald-700"}>{crop.advice}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section id="tips" className={darkMode ? "rounded-[2rem] border border-slate-700 bg-slate-900/80 p-6 shadow-md" : "rounded-[2rem] border border-slate-200 bg-white p-6 shadow-md"}>
          <p className={darkMode ? "text-sm font-semibold uppercase tracking-[0.3em] text-slate-400" : "text-sm font-semibold uppercase tracking-[0.3em] text-slate-500"}>{t("ecoSection.label")}</p>
          <h3 className={darkMode ? "mt-1 text-2xl font-semibold text-white" : "mt-1 text-2xl font-semibold text-slate-900"}>{t("eco")}</h3>
          <ul className="mt-4 space-y-3">
            {ecoTips.map((tip) => (
              <li key={tip} className={darkMode ? "flex gap-3 rounded-2xl bg-lime-500/10 p-4 text-sm text-slate-300" : "flex gap-3 rounded-2xl bg-lime-50 p-4 text-sm text-slate-700"}>
                <span className="text-lg">🌿</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="ai-assistant"
          className={
            darkMode
              ? "rounded-[2rem] border border-violet-700 bg-slate-900/80 p-6 shadow-md transition-all duration-300"
              : "rounded-[2rem] border border-violet-200 bg-white p-6 shadow-md transition-all duration-300"
          }
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p
                className={
                  darkMode
                    ? "text-sm font-semibold uppercase tracking-[0.3em] text-violet-300"
                    : "text-sm font-semibold uppercase tracking-[0.3em] text-violet-600"
                }
              >
                {t("aiAssistant.header")}
              </p>

              <h3
                className={
                  darkMode
                    ? "mt-1 text-2xl font-semibold text-white"
                    : "mt-1 text-2xl font-semibold text-slate-900"
                }
              >
                {t("aiAssistant.title")}
              </h3>

              <p
                className={
                  darkMode
                    ? "mt-2 text-sm text-slate-300"
                    : "mt-2 text-sm text-slate-600"
                }
              >
                {t("aiAssistant.subtitle")}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setChatOpen((current) => !current);
                setAiError("");
              }}
              className={
                darkMode
                  ? "rounded-full bg-violet-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-500/20"
                  : "rounded-full bg-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-500/20"
              }
            >
              {chatOpen ? t("aiAssistant.close") : t("aiAssistant.ask")}
            </button>
          </div>

          <div
            className={
              chatOpen
                ? "mt-6 max-h-[1800px] opacity-100"
                : "mt-6 max-h-0 overflow-hidden opacity-0"
            }
          >
            <div
              className={
                darkMode
                  ? "rounded-[1.75rem] border border-slate-700 bg-slate-950/90 p-6 shadow-xl"
                  : "rounded-[1.75rem] border border-violet-100 bg-violet-50 p-6 shadow-xl"
              }
            >
              <div className="flex flex-col gap-4">
                <label className="sr-only" htmlFor="farm-ai-question">
                  {t("aiAssistant.placeholder")}
                </label>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <input
                    id="farm-ai-question"
                    type="text"
                    value={aiQuestion}
                    onChange={(event) => setAiQuestion(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        askFarmAI();
                      }
                    }}
                    placeholder={t("aiAssistant.placeholder")}
                    className={
                      darkMode
                        ? "flex-1 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-100 outline-none focus:border-violet-400"
                        : "flex-1 rounded-2xl border border-violet-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-violet-500"
                    }
                  />
<button
  type="button"
  onClick={startAIListening}
  disabled={isListening || aiLoading}
  className={
    isListening
      ? "rounded-2xl bg-red-600 px-5 py-3 text-sm font-semibold text-white animate-pulse"
      : "rounded-2xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
  }
>
  {isListening ? t("aiAssistant.listening") : t("aiAssistant.voice")}
</button>
                  <button
                    type="button"
                    onClick={askFarmAI}
                    disabled={aiLoading || !aiQuestion.trim()}
                    className="rounded-2xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {aiLoading ? t("aiAssistant.thinking") : t("aiAssistant.ask")}
                  </button>
                </div>

                {aiError && (
                  <div className="rounded-2xl bg-red-100 p-4 text-sm text-red-700">
                    ⚠️ {aiError}
                  </div>
                )}

                <div className="space-y-3">
                  {chatHistory.length === 0 && !aiLoading ? (
                    <div className={
                      darkMode
                        ? "rounded-2xl border border-slate-700 bg-slate-900/80 p-4 text-sm text-slate-300"
                        : "rounded-2xl border border-violet-100 bg-violet-50 p-4 text-sm text-slate-700"
                    }>
                      {t("aiAssistant.startMessage")}
                    </div>
                  ) : null}

                  {chatHistory.map((message, index) => (
                    <div
                      key={`${message.role}-${index}`}
                      className={
                        message.role === "user"
                          ? "rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-slate-800"
                          : "rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm text-slate-800"
                      }
                    >
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                        {message.role === "user" ? t("aiAssistant.roleUser") : t("aiAssistant.roleAssistant")}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap leading-6">
                        {message.text}
                      </p>
                    </div>
                  ))}

                  {aiLoading && (
                    <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm text-slate-700">
                      {t("aiAssistant.loadingMessage")}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer
  className={
    darkMode
      ? "mt-10 border-t border-slate-700 bg-slate-900/80 py-8 text-center text-sm text-slate-300"
      : "mt-10 border-t border-emerald-100 bg-emerald-50/70 py-8 text-center text-sm text-slate-600"
  }
>
  <div className="mx-auto max-w-3xl px-4">
    <h3
      className={
        darkMode
          ? "text-xl font-bold text-emerald-300"
          : "text-xl font-bold text-emerald-700"
      }
    >
      🌾 {t("footer.title")}
    </h3>

    <p className="mt-2 font-medium">
      {t("footer.designedBy")}
    </p>

    <p className="mt-1">
      {t("footer.role")}
    </p>

    <p className="mt-3 text-xs opacity-80">
      {t("footer.copyright")}
    </p>
  </div>
</footer>

    </div>
  );
}

export default App;
    