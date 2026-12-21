import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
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

const SPEECH_LANGUAGES = {
  en: "en-IN",
  hi: "hi-IN",
  kn: "kn-IN",
  te: "te-IN",
  ta: "ta-IN",
  ml: "ml-IN",
};

const getSpeechLocale = (language = "en") => {
  const baseLang = String(language || "en").toLowerCase().split("-")[0];
  return SPEECH_LANGUAGES[baseLang] || "en-IN";
};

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
  const [weatherError, setWeatherError] = useState("");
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
  const [lastFailedQuestion, setLastFailedQuestion] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isLocationListening, setIsLocationListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const aiRecognitionRef = useRef(null);
  const defaultApiBaseUrl = "";
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || defaultApiBaseUrl;
  const aiEndpoint = `${apiBaseUrl.replace(/\/$/, "")}/api/ask-gemini`;

  useEffect(() => {
    let cancelled = false;

    const loadWeather = async () => {
      setLoading(true);
      setWeatherError("");

      try {
        const weatherData = await getWeather(city);
        if (cancelled) return;

        setWeather(weatherData);
        setLastUpdated(new Date().toLocaleTimeString());

        const forecastData = await getForecast(city);

        if (!cancelled) {
          setForecast(forecastData);
        }
      } catch (error) {
        if (!cancelled) {
          setWeatherError(error?.message || "Unable to retrieve weather information.");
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

  useEffect(() => {
    document.documentElement.classList.toggle("dark-theme", darkMode);
    return () => {
      document.documentElement.classList.remove("dark-theme");
    };
  }, [darkMode]);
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

      try {
        setWeatherError("");
        const weatherData = await getWeatherByCoords(latitude, longitude);
        const forecastData = await getForecastByCoords(latitude, longitude);

        setWeather(weatherData);
        setForecast(forecastData);
        setLastUpdated(new Date().toLocaleTimeString());
        const canonicalCity = getCanonicalCityName(weatherData.name || city) || "Bangalore";
        setCity(canonicalCity);
        setQuery(canonicalCity);
      } catch (error) {
        setWeatherError(error?.message || t("favorites.unableToGetLocation"));
      }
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
    setVoiceError(t("favorites.voiceNotSupported"));
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = getSpeechLocale(i18n.language);
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  setVoiceError("");
  setIsLocationListening(true);

  recognition.onresult = (event) => {
    const spokenCity = event.results?.[0]?.[0]?.transcript?.trim();
    if (spokenCity) {
      setQuery(spokenCity);
      setCity(spokenCity);
    }
    setVoiceError("");
    setIsLocationListening(false);
  };

  recognition.onerror = (event) => {
    setIsLocationListening(false);

    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      setVoiceError(t("aiAssistant.errors.micPermission"));
    } else if (event.error !== "aborted") {
      setVoiceError(t("aiAssistant.errors.unableToHear"));
    }
  };

  recognition.onend = () => {
    setIsLocationListening(false);
  };

  try {
    recognition.start();
  } catch {
    setIsLocationListening(false);
    setVoiceError(t("aiAssistant.errors.micPermission"));
  }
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
    tone: darkMode
      ? "border border-sky-400/25 border-l-4 border-l-sky-400 bg-sky-500/12 text-sky-100"
      : "border border-[#9ec2df] border-l-4 border-l-sky-600 bg-gradient-to-r from-[#e2effa] to-[#eef5fc] text-[#0c2d4a]"
  });
}

if ((weather?.main?.temp ?? 0) > 30) {
  alerts.push({
    title: `☀️ ${t("alertsItems.heat.title")}`,
    detail: t("alertsItems.heat.detail"),
    tone: darkMode
      ? "border border-amber-400/25 border-l-4 border-l-amber-400 bg-amber-500/12 text-amber-100"
      : "border border-[#e3c68b] border-l-4 border-l-amber-600 bg-gradient-to-r from-[#fbf0d9] to-[#fdf7eb] text-[#452b05]"
  });
}

if ((weather?.wind?.speed ?? 0) > 5) {
  alerts.push({
    title: `💨 ${t("alertsItems.wind.title")}`,
    detail: t("alertsItems.wind.detail"),
    tone: darkMode
      ? "border border-red-400/25 border-l-4 border-l-red-400 bg-red-500/12 text-red-100"
      : "border border-[#e0adad] border-l-4 border-l-red-600 bg-gradient-to-r from-[#fae6e6] to-[#fdf2f2] text-[#4d1414]"
  });
}
if (alerts.length === 0) {
  alerts.push({
    title: `✅ ${t("alertsItems.normal.title")}`,
    detail: t("alertsItems.normal.detail"),
    tone: darkMode
      ? "border border-emerald-400/25 border-l-4 border-l-emerald-400 bg-emerald-500/10 text-emerald-100"
      : "border border-[#8fcab2] border-l-4 border-l-[#14634c] bg-gradient-to-r from-[#dcf2e8] to-[#eef8f3] text-[#0c3b2c]"
  });
}
  const insights = [
    {
      title: t("insights.rain.title"),
      value: `${rainChance}%`,
      detail: t("insights.rain.detail", { value: rainChance }),
      tone: darkMode
        ? "border border-sky-400/25 bg-sky-500/10 text-sky-100"
        : "border border-[#9ec2df] border-l-4 border-l-sky-600 bg-gradient-to-r from-[#e2effa] to-[#eef5fc] text-[#0c2d4a]"
    },
    {
      title: t("insights.water.title"),
      value: weather?.main?.humidity > 70 ? t("insights.water.valueHigh") : t("insights.water.valueLow"),
      detail: t("insights.water.detail"),
      tone: darkMode
        ? "border border-emerald-400/25 bg-emerald-500/10 text-emerald-100"
        : "border border-[#8fcab2] border-l-4 border-l-[#14634c] bg-gradient-to-r from-[#dcf2e8] to-[#eef8f3] text-[#0c3b2c]"
    },
    {
      title: t("insights.pest.title"),
      value: `${windSpeed}`,
      detail: t("insights.pest.detail"),
      tone: darkMode
        ? "border border-teal-400/20 bg-teal-500/10 text-teal-100"
        : "border border-[#9cc9c3] border-l-4 border-l-teal-600 bg-gradient-to-r from-[#e0f0ee] to-[#eef7f6] text-[#113934]"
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
  useEffect(() => {
    return () => {
      if (aiRecognitionRef.current) {
        aiRecognitionRef.current.abort();
        aiRecognitionRef.current = null;
      }
    };
  }, []);

  const startAIListening = () => {
  if (isListening && aiRecognitionRef.current) {
    aiRecognitionRef.current.stop();
    aiRecognitionRef.current = null;
    setIsListening(false);
    return;
  }

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    setAiError(t("aiAssistant.errors.voiceNotSupported"));
    return;
  }

  const recognition = new SpeechRecognition();
  aiRecognitionRef.current = recognition;

  recognition.lang = getSpeechLocale(i18n.language);
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  setIsListening(true);
  setAiError("");

  recognition.onresult = (event) => {
    const spokenText = event.results?.[0]?.[0]?.transcript?.trim();
    if (spokenText) {
      setAiQuestion((current) =>
        current ? `${current} ${spokenText}` : spokenText
      );
    } else {
      setAiError(t("aiAssistant.errors.unableToHear"));
    }

    aiRecognitionRef.current = null;
    setIsListening(false);
  };

  recognition.onerror = (event) => {
    aiRecognitionRef.current = null;
    setIsListening(false);

    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      setAiError(t("aiAssistant.errors.micPermission"));
    } else if (event.error === "language-not-supported") {
      setAiError(t("aiAssistant.errors.voiceNotSupported"));
    } else if (event.error !== "aborted") {
      setAiError(t("aiAssistant.errors.unableToHear"));
    }
  };

  recognition.onend = () => {
    aiRecognitionRef.current = null;
    setIsListening(false);
  };

  try {
    recognition.start();
  } catch {
    aiRecognitionRef.current = null;
    setIsListening(false);
    setAiError(t("aiAssistant.errors.micPermission"));
  }
};
const askFarmAI = async (retryQuestion = "") => {
  const isRetry = typeof retryQuestion === "string" && retryQuestion.trim().length > 0;
  const question = (isRetry ? retryQuestion : aiQuestion).trim();
  if (!question || aiLoading) return;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  setAiLoading(true);
  setAiError("");
  setLastFailedQuestion("");
  if (!isRetry) {
    setChatHistory((current) => [
      ...current,
      { role: "user", text: question },
    ]);
    setAiQuestion("");
  }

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

    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : null;
    clearTimeout(timeoutId);

    if (!response.ok || !data || !data.success || typeof data.answer !== "string") {
      const message =
        data?.error ||
        (response.status === 401 || response.status === 403
          ? t("aiAssistant.errors.missingApiKey")
          : response.status === 429
          ? t("aiAssistant.errors.rateLimit")
          : response.status === 504
          ? t("aiAssistant.errors.timeout")
          : response.status >= 500
          ? "The AI service is unavailable. Please make sure GEMINI_API_KEY is configured in Settings > Secrets and try again."
          : t("aiAssistant.errors.unable"));

      setLastFailedQuestion(question);
      setAiError(message);
      return;
    }

    setChatHistory((current) => [
      ...current,
      { role: "assistant", text: data.answer.trim() },
    ]);
  } catch (error) {
    const safeMessage =
      error.name === "AbortError"
        ? t("aiAssistant.errors.timeout")
        : error.message || t("aiAssistant.errors.connection");
    setLastFailedQuestion(question);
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
    <div className={darkMode ? "app-shell is-dark" : "app-shell"}>
      <header className="site-header">
        <div className="site-brand">
          <p className="text-xs font-semibold uppercase tracking-[0.2em]">{t("siteTitle")}</p>
          <h1 className={darkMode ? "text-2xl font-bold text-[#eef4f2] sm:text-3xl" : "text-2xl font-bold text-[#0f1f1c] sm:text-3xl"}>{t("title")}</h1>
        </div>
        <nav className="site-nav">
          <a href="#forecast">{t("nav.forecast")}</a>
          <a href="#alerts">{t("nav.alerts")}</a>
          <a href="#tips">{t("nav.eco")}</a>
          <button
            type="button"
            onClick={toggleDarkMode}
          >
            {darkMode ? t("theme.dark") : t("theme.light")}
          </button>
          <div className="relative z-50">
  <button
    type="button"
    onClick={() => setShowFavorites(!showFavorites)}
  >
    ⭐ {t("favorites.title")}
  </button>

  {showFavorites && (
    <div
      className={
        darkMode
          ? "absolute right-0 z-50 mt-2 w-48 rounded-xl border border-[#2f4943] bg-[#101b19] p-3 shadow-xl"
          : "absolute right-0 z-50 mt-2 w-48 rounded-xl border border-[#d6e2de] bg-white p-3 shadow-xl"
      }
    >
      {favorites.length === 0 ? (
        <div>
          <p className="text-sm font-medium">{t("favorites.empty")}</p>
          <p className="mt-1 text-xs">{t("favorites.emptyDetail")}</p>
        </div>
      ) : (
        favorites.map((place) => (
          <button
            key={place}
            type="button"
            onClick={() => selectCity(place)}
            className="block w-full rounded-lg px-3 py-2 text-left text-sm"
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
            value={(i18n.language || "en").split("-")[0]}
            onChange={(e) => changeLanguage(e.target.value)}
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

      <main className="dashboard-main">
        <section className="hero-card p-6 sm:p-8 lg:p-10">
          <div className="hero-layout">
            <div className="max-w-2xl">
              <div className="mb-4 inline-flex items-center rounded-lg px-3 py-1 text-xs font-semibold tracking-wide">
                🌾 {t("outlook")}
              </div>
              <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {t("hero.heading")}
              </h2>
              <p className="mt-4 text-lg">{t("hero.description")}</p>
              <div className="search-panel mt-5 flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.2em]">{t("summary.label")}</p>
                  <p className="mt-1 text-sm">{t("summary.text", { city: displayLocationName, value: rainChance })}</p>
                </div>
                <div className="search-controls flex gap-2 flex-wrap">
  <input
    value={getLocalizedCityName(query, i18n.language)}
    onChange={(event) => setQuery(event.target.value)}
    placeholder={t("search.placeholder")}
    className="rounded-lg px-3 py-2 text-sm outline-none"
  />

  <button
    type="button"
    onClick={() => selectCity(query.trim() || "Bangalore")}
    className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold"
  >
    {t("search.button")}
  </button>

  <button
    type="button"
    onClick={useCurrentLocation}
    className="btn-secondary rounded-lg px-4 py-2 text-sm font-semibold"
  >
    📍 {t("favorites.useLocation")}
  </button>
  <button
  type="button"
  onClick={startVoiceSearch}
  disabled={isLocationListening}
  className={
    isLocationListening
      ? "btn-listening rounded-lg px-4 py-2 text-sm font-semibold animate-pulse"
      : "btn-secondary rounded-lg px-4 py-2 text-sm font-semibold"
  }
>
  {isLocationListening ? "🎙️ Listening..." : `🎤 ${t("favorites.voice")}`}
</button>
<button
  type="button"
  onClick={addFavorite}
  className="btn-favorite rounded-lg px-4 py-2 text-sm font-semibold"
>
  ⭐ {t("favorites.add")}
</button>
{voiceError && (
  <p className="w-full text-xs text-amber-200">
    ⚠️ {voiceError}
  </p>
)}
</div>
              </div>
            </div>
            <div className="current-weather-card rounded-3xl p-6 text-white shadow-lg">
              <p className="text-sm uppercase tracking-[0.3em]">{t("weather.statusLabel")}</p>
              <p className="mt-3 text-5xl font-semibold">{loading ? t("weather.fetching") : weatherTemperature}</p>
              <p className="mt-2 text-lg text-[#e2eeea]">{weatherDescription}</p>
              {weatherError && (
                <p className="mt-2 text-sm text-amber-200">⚠️ {weatherError}</p>
              )}
              {lastUpdated && (
  <p className="weather-updated mt-2 text-sm">
    ⏰ {t("favorites.lastUpdated")} {lastUpdated}
  </p>
)}
            </div>
          </div>
        </section>

        <section id="forecast" className="dashboard-grid forecast-grid">
          <div className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="section-eyebrow text-xs font-bold uppercase tracking-[0.22em]">{t("forecastSection.label")}</p>
                <h3 className={darkMode ? "mt-1 text-2xl font-semibold text-[#eef4f2]" : "mt-1 text-2xl font-semibold text-[#0f1f1c]"}>{t("forecastSection.title")}</h3>
              </div>
              <div className={darkMode ? "rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-200" : "rounded-lg border border-[#8ec7b1] bg-[#d9efe6] px-3 py-1 text-xs font-semibold text-[#0c4433]"}>🌦️ {t("forecastSection.lightBreeze")}</div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {forecastCards.map((item, index) => (
                <div
                  key={item.day}
                  className={
                    index === 0
                      ? darkMode
                        ? "rounded-xl border border-emerald-400/30 border-l-4 border-l-emerald-400 bg-[#142522] p-4"
                        : "rounded-xl border border-[#86c2aa] border-l-4 border-l-[#14634c] bg-gradient-to-br from-[#dbf1e7] via-[#e8f6f0] to-[#f4fbf8] p-4"
                      : darkMode
                      ? "rounded-xl border border-[#213430] bg-[#142220] p-4"
                      : "rounded-xl border border-[#bdd5cb] bg-gradient-to-b from-[#f0f7f4] to-[#e5f0eb] p-4"
                  }
                >
                  <p className={darkMode ? "font-semibold text-[#eef4f2]" : "font-semibold text-[#0d211d]"}>{item.day}</p>
                  <p className={darkMode ? "mt-1 text-sm text-[#9cb2ad]" : "mt-1 text-sm text-[#324f49]"}>{item.outlook}</p>
                  <div className="mt-3 flex items-end justify-between">
                    <p className={darkMode ? "text-xl font-bold text-white tabular-nums" : "text-xl font-bold text-[#0b3a2b] tabular-nums"}>{item.temp}</p>
                    <p className={darkMode ? "text-sm font-semibold text-emerald-300 tabular-nums" : "text-sm font-semibold text-[#14634c] tabular-nums"}>{t("forecastSection.rain")} {item.rain}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-6">
            <p className="section-eyebrow text-xs font-bold uppercase tracking-[0.22em]">{t("guidanceSection.label")}</p>
            <h3 className={darkMode ? "mt-1 text-2xl font-semibold text-[#eef4f2]" : "mt-1 text-2xl font-semibold text-[#0d211d]"}>{t("guidanceSection.title")}</h3>
            <div className="mt-4 grid gap-3">
              {insights.map((insight) => (
                <div key={insight.title} className={`rounded-xl p-4 ${insight.tone}`}>
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold">{insight.title}</p>
                    <p className="text-lg font-bold tabular-nums">{insight.value}</p>
                  </div>
                  <p className="mt-1 text-sm opacity-90">{insight.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="dashboard-grid secondary-grid">
          <div id="alerts" className="p-6">
            <p className="section-eyebrow text-xs font-bold uppercase tracking-[0.22em]">{t("alertsSection.label")}</p>
            <h3 className={darkMode ? "mt-1 text-2xl font-semibold text-[#eef4f2]" : "mt-1 text-2xl font-semibold text-[#0d211d]"}>{t("alertsSection.title")}</h3>
            <div className="mt-4 space-y-3">
              {alerts.map((alert) => (
                <div key={alert.title} className={`rounded-xl p-4 ${alert.tone}`}>
                  <p className="font-semibold">{alert.title}</p>
                  <p className="mt-1 text-sm opacity-90">{alert.detail}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="section-eyebrow text-xs font-bold uppercase tracking-[0.22em]">{t("recommendationsSection.label")}</p>
                <h3 className={darkMode ? "mt-1 text-2xl font-semibold text-[#eef4f2]" : "mt-1 text-2xl font-semibold text-[#0d211d]"}>{t("recommendations")}</h3>
              </div>
              <div className={darkMode ? "rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-sm" : "rounded-lg border border-[#8ec7b1] bg-[#d9efe6] px-2.5 py-1 text-sm"}>🌱</div>
            </div>
            <div className="mt-4 space-y-3">
              {cropTips.map((crop) => (
                <div
                  key={crop.crop}
                  className={
                    darkMode
                      ? "rounded-xl border border-[#213430] border-l-4 border-l-emerald-400 bg-[#142220] p-4"
                      : "rounded-xl border border-[#b4d3c6] border-l-4 border-l-[#14634c] bg-gradient-to-r from-[#e3f2eb] to-[#f1f9f5] p-4"
                  }
                >
                  <p className={darkMode ? "font-semibold text-emerald-300" : "font-semibold text-[#0c4a37]"}>{crop.crop}</p>
                  <p className={darkMode ? "mt-1 text-sm text-[#9cb2ad]" : "mt-1 text-sm text-[#2f4d46]"}>{crop.advice}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section id="tips" className="dashboard-card p-6">
          <p className="section-eyebrow text-xs font-bold uppercase tracking-[0.22em]">{t("ecoSection.label")}</p>
          <h3 className={darkMode ? "mt-1 text-2xl font-semibold text-[#eef4f2]" : "mt-1 text-2xl font-semibold text-[#0d211d]"}>{t("eco")}</h3>
          <ul className="mt-4 space-y-3">
            {ecoTips.map((tip) => (
              <li
                key={tip}
                className={
                  darkMode
                    ? "flex items-start gap-3 rounded-xl border border-[#213430] border-l-4 border-l-emerald-400/80 bg-[#142220] p-4 text-sm text-[#dbe7e4]"
                    : "flex items-start gap-3 rounded-xl border border-[#b4d3c6] border-l-4 border-l-[#1b7a5d] bg-gradient-to-r from-[#e4f3ec] to-[#f2faf6] p-4 text-sm text-[#1a3831]"
                }
              >
                <span className="text-lg leading-5">🌿</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="ai-assistant"
          className="dashboard-card assistant-card p-6 transition-all duration-300"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="section-eyebrow text-xs font-bold uppercase tracking-[0.22em]">
                {t("aiAssistant.header")}
              </p>

              <h3
                className={
                  darkMode
                    ? "mt-1 text-2xl font-semibold text-[#eef4f2]"
                    : "mt-1 text-2xl font-semibold text-[#0f1f1c]"
                }
              >
                {t("aiAssistant.title")}
              </h3>

              <p
                className={
                  darkMode
                    ? "mt-2 text-sm text-[#9cb2ad]"
                    : "mt-2 text-sm text-[#415551]"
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
              className="btn-primary rounded-lg px-5 py-2.5 text-sm font-semibold"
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
                  ? "rounded-xl border border-[#213430] bg-[#0c1614]/80 p-5"
                  : "rounded-xl border border-[#b2d1c4] bg-[#e6f1ec]/80 p-5"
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
                    disabled={aiLoading}
                    onChange={(event) => setAiQuestion(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        askFarmAI();
                      }
                    }}
                    placeholder={t("aiAssistant.placeholder")}
                    className={
                      darkMode
                        ? "flex-1 rounded-lg border border-[#2f4943] bg-[#101b19] px-4 py-2.5 text-sm text-[#eef4f2] outline-none focus:border-emerald-400 disabled:opacity-60"
                        : "flex-1 rounded-lg border border-[#8cb6a6] bg-white px-4 py-2.5 text-sm text-[#0d211d] shadow-sm outline-none focus:border-[#14634c] disabled:opacity-60"
                    }
                  />
<button
  type="button"
  onClick={startAIListening}
  disabled={aiLoading}
  aria-pressed={isListening}
  className={
    isListening
      ? "btn-listening rounded-lg px-5 py-2.5 text-sm font-semibold animate-pulse"
      : "btn-secondary rounded-lg px-5 py-2.5 text-sm font-semibold"
  }
>
  {isListening ? t("aiAssistant.listening") : t("aiAssistant.voice")}
</button>
                  <button
                    type="button"
                    onClick={() => askFarmAI()}
                    disabled={aiLoading || !aiQuestion.trim()}
                    className="btn-primary rounded-lg px-6 py-2.5 text-sm font-semibold"
                  >
                    {aiLoading ? t("aiAssistant.thinking") : t("aiAssistant.ask")}
                  </button>
                </div>

                {aiError && (
                  <div
                    className={
                      darkMode
                        ? "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/30 border-l-4 border-l-red-400 bg-red-500/12 p-4 text-sm text-red-100"
                        : "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e0adad] border-l-4 border-l-red-600 bg-gradient-to-r from-[#fae6e6] to-[#fdf2f2] p-4 text-sm text-[#4d1414]"
                    }
                  >
                    <span>⚠️ {aiError}</span>
                    {lastFailedQuestion && (
                      <button
                        type="button"
                        onClick={() => askFarmAI(lastFailedQuestion)}
                        disabled={aiLoading}
                        className="rounded-lg bg-red-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                <div className="space-y-3">
                  {chatHistory.length === 0 && !aiLoading ? (
                    <div className={
                      darkMode
                        ? "rounded-xl border border-[#213430] bg-[#101b19] p-4 text-sm text-[#9cb2ad]"
                        : "rounded-xl border border-[#b4d3c6] bg-white p-4 text-sm text-[#324f49] shadow-sm"
                    }>
                      {t("aiAssistant.startMessage")}
                    </div>
                  ) : null}

                  {chatHistory.map((message, index) => (
                    <div
                      key={`${message.role}-${index}`}
                      className={
                        message.role === "user"
                          ? darkMode
                            ? "rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm text-[#eef4f2]"
                            : "rounded-xl border border-[#8cc5ae] bg-gradient-to-r from-[#d7efe4] to-[#e7f6ef] p-4 text-sm text-[#0b3a2b]"
                          : darkMode
                          ? "rounded-xl border border-[#213430] border-l-4 border-l-emerald-400 bg-[#101b19] p-4 text-sm text-[#dbe7e4]"
                          : "rounded-xl border border-[#b4d3c6] border-l-4 border-l-[#14634c] bg-white p-4 text-sm text-[#0d211d] shadow-sm"
                      }
                    >
                      <p className={darkMode ? "text-xs font-bold uppercase tracking-[0.16em] text-emerald-300" : "text-xs font-bold uppercase tracking-[0.16em] text-[#14634c]"}>
                        {message.role === "user" ? t("aiAssistant.roleUser") : t("aiAssistant.roleAssistant")}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap leading-6">
                        {message.text}
                      </p>
                    </div>
                  ))}

                  {aiLoading && (
                    <div
                      className={
                        darkMode
                          ? "rounded-xl border border-[#213430] bg-[#101b19] p-4 text-sm text-[#9cb2ad]"
                          : "rounded-xl border border-[#b4d3c6] bg-white p-4 text-sm text-[#324f49] shadow-sm"
                      }
                    >
                      {t("aiAssistant.loadingMessage")}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer py-10 text-center text-sm">
  <div className="mx-auto max-w-3xl px-4">
    <h3 className="text-lg font-bold tracking-tight">
      🌾 {t("footer.title")}
    </h3>

    <p className="mt-2 font-medium text-[#e2eeea]">
      {t("footer.designedBy")}
    </p>

    <p className="footer-meta mt-1">
      {t("footer.role")}
    </p>

    <p className="footer-meta mt-3 text-xs opacity-80">
      {t("footer.copyright")}
    </p>
  </div>
</footer>

    </div>
  );
}

export default App;
    