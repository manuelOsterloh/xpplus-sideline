import { profileMessages } from "./messages-profiles";
import { deOverrides } from "./messages-de";
import { appMessages } from "./messages-app";
import { componentMessages } from "./messages-components";
import { translateDomain } from "./messages-domain";

export type MidfieldLocale = "de" | "en";
export const languagePreferenceKey = "midfield-language";

export function preferredLanguage(
  saved: string | null,
  languages: readonly string[],
): MidfieldLocale {
  if (saved === "de" || saved === "en") return saved;
  for (const language of languages) {
    const primary = language.toLowerCase().split("-")[0];
    if (primary === "de" || primary === "en") return primary;
  }
  return "de";
}

const english = { ...componentMessages, ...appMessages, ...profileMessages };
export function translate(
  locale: MidfieldLocale,
  source: string,
  params?: Record<string, string | number>,
): string {
  const text =
    locale === "de"
      ? (Object.hasOwn(deOverrides, source) ? deOverrides[source]! : source)
      : Object.hasOwn(english, source)
        ? english[source]!
        : translateDomain(source);
  return params
    ? text.replace(/\{(\w+)\}/g, (token, key: string) =>
        Object.hasOwn(params, key) ? String(params[key]) : token,
      )
    : text;
}
