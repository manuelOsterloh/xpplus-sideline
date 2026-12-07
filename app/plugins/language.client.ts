import { languagePreferenceKey, preferredLanguage } from "#shared/i18n";

export default defineNuxtPlugin((nuxtApp) => {
  const { locale } = useMidfieldI18n();
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(languagePreferenceKey);
  } catch {
    // Browser preferences are available even when storage is disabled.
  }

  const languages = navigator.languages?.length
    ? navigator.languages
    : [navigator.language];
  locale.value = preferredLanguage(saved, languages);
  function sync(event: StorageEvent) {
    if (event.key === languagePreferenceKey || event.key === null) {
      locale.value = preferredLanguage(event.newValue, languages);
    }
  }
  window.addEventListener("storage", sync);
  nuxtApp.vueApp.onUnmount(() => window.removeEventListener("storage", sync));
  useHead(() => ({
    htmlAttrs: { lang: locale.value },
    meta: [
      {
        name: "description",
        content:
          locale.value === "en"
            ? "Record American football stats on the sideline, review live results and keep working offline on your tablet."
            : "Football-Statistiken direkt an der Sideline erfassen, auswerten und offline auf dem Tablet nutzen.",
      },
    ],
  }));
});
