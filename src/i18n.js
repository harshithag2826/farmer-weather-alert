import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./translations/en";
import hi from "./translations/hi";
import kn from "./translations/kn";
import te from "./translations/te";
import ta from "./translations/ta";
import ml from "./translations/ml";

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      hi: { translation: hi },
      kn: { translation: kn },
      te: { translation: te },
      ta: { translation: ta },
      ml: { translation: ml }
    },
    lng: "en",
    interpolation: {
      escapeValue: false
    }
  });

export default i18n;