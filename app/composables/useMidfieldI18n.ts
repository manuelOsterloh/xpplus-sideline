import {
  languagePreferenceKey,
  translate,
  type MidfieldLocale,
} from "#shared/i18n";

export function useMidfieldI18n() {
  const locale = useState<MidfieldLocale>("midfield-locale", () => "de");

  function setLocale(language: MidfieldLocale) {
    if (language !== "de" && language !== "en") return;
    locale.value = language;
    if (import.meta.client) {
      try {
        localStorage.setItem(languagePreferenceKey, language);
      } catch {
        // The current session can still use the chosen language without storage.
      }
    }
  }

  function t(source: string, params?: Record<string, string | number>) {
    return translate(locale.value, source, params);
  }

  function playCount(count: number) {
    return t(count === 1 ? "{count} Spielzug" : "{count} Spielzüge", { count });
  }

  return { locale, setLocale, t, playCount };
}
