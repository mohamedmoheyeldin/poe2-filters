/**
 * The page's language, from its address (/pt/guide is Portuguese; see cloud/src/shared/i18n.ts).
 * Set once when the page loads: changing language is a new page, like any link.
 *
 *   t({ en: "Download", pt: "Baixar", ... })   the text in this page's language (English if missing)
 *   href("/guide")                             the link in this page's language when it's translated
 */
import { HTML_LANG, localPath, splitLang, type Lang } from "@shared/i18n";

export { LANG_NAMES, LANGS, isTranslated, type Lang } from "@shared/i18n";

const here = splitLang(typeof location === "undefined" ? "/" : location.pathname);
/** This page's language. */
export const lang: Lang = here.lang;
/** This page's English address ("/pt/guide" -> "/guide"). */
export const basePath: string = here.path;

/** One text in every language. English is required; any other missing language falls back to it. */
export type Tr<T = string> = { en: T } & Partial<Record<Exclude<Lang, "en">, T>>;
export const t = <T,>(m: Tr<T>): T => (m[lang as keyof Tr<T>] as T | undefined) ?? m.en;

/** A link in this page's language (untranslated pages keep their English address). */
export const href = (path: string): string => localPath(path, lang);

/** Dates and numbers in this page's language. */
export const locale = HTML_LANG[lang];

/** The visitor's saved choice ("poe2f.lang"), so the suggestion bar stays away once answered. */
export const SAVED_LANG = "poe2f.lang";
