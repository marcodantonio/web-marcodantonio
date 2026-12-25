import { isLang, type Lang } from "../i18n/index.ts";

/** Cookie with the language that the visitor chose. */
export const LANG_COOKIE = "lang";

/**
 * Language for the first page. A crawler sends no language, so it keeps the page
 * that it asked for. A redirect by country would hide the Italian page from it.
 */
export function preferredLang(chosen: string | undefined, accepted: string | null): Lang {
  if (isLang(chosen)) {
    return chosen;
  }

  const first = accepted?.split(",")[0].trim().toLowerCase();

  return !first || first.startsWith("*") || first.startsWith("it") ? "it" : "en";
}

export const homePath = (lang: Lang) => (lang === "it" ? "/" : "/en");
export const explorePath = (lang: Lang) => (lang === "it" ? "/esplora" : "/en/explore");
/** True on the page of the map, in both languages. */
export const isExplore = (path: string) => path === explorePath("it") || path === explorePath("en");
export const privacyPath = (lang: Lang) => (lang === "it" ? "/privacy" : "/en/privacy");
/** The file that the host sends for an address without a page. */
export const missingPath = (lang: Lang) => (lang === "it" ? "/404" : "/en/404");
