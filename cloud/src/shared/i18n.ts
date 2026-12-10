/**
 * The site in other languages. English is the main site at its usual addresses; each other
 * language lives under its own prefix (/pt, /pt/desktop, /pt/guide...) so search engines can list
 * every language separately (hreflang). Only the pages in TRANSLATED_PAGES have translations; the
 * rest of the site (filters, editor, community) stays in English for now.
 *
 * Shared by the Worker (page titles, descriptions, search data: seo.ts), the build (pre-built pages:
 * prerender.ts) and the React pages (web/src/i18n). Filter, look and item names stay in English
 * everywhere: they're what the game and the .filter files use.
 */

export const LANGS = ["en", "pt", "es", "de", "ru", "ko"] as const;
export type Lang = (typeof LANGS)[number];

/** Each language's own name, as its speakers write it. */
export const LANG_NAMES: Record<Lang, string> = { en: "English", pt: "Português", es: "Español", de: "Deutsch", ru: "Русский", ko: "한국어" };

/** <html lang> and hreflang values. Portuguese is written for Brazil, where most Portuguese-speaking players are. */
export const HTML_LANG: Record<Lang, string> = { en: "en", pt: "pt-BR", es: "es", de: "de", ru: "ru", ko: "ko" };

/** Open Graph locale for share cards. */
export const OG_LOCALE: Record<Lang, string> = { en: "en_US", pt: "pt_BR", es: "es_ES", de: "de_DE", ru: "ru_RU", ko: "ko_KR" };

/** English addresses of the pages that exist in every language. */
export const TRANSLATED_PAGES = ["/", "/desktop", "/guide", "/lootsync"] as const;

const PREFIX = /^\/(pt|es|de|ru|ko)(?=\/|$)/;

/** "/pt/guide" -> { lang: "pt", path: "/guide" }; "/filters" -> { lang: "en", path: "/filters" }. */
export function splitLang(pathname: string): { lang: Lang; path: string } {
  const m = PREFIX.exec(pathname);
  if (!m) return { lang: "en", path: pathname };
  return { lang: m[1] as Lang, path: pathname.slice(m[0].length) || "/" };
}

/** Whether an English address has translations. */
export const isTranslated = (path: string): boolean => (TRANSLATED_PAGES as readonly string[]).includes(path.replace(/(.)\/$/, "$1"));

/** The address of an English page in a language: "/guide" + "pt" -> "/pt/guide". Untranslated pages keep their English address. */
export function localPath(path: string, lang: Lang): string {
  if (lang === "en" || !isTranslated(path.split(/[?#]/)[0])) return path;
  const [p, rest = ""] = path.split(/(?=[?#])/);
  return `/${lang}${p === "/" ? "" : p}${rest}`;
}

/** Titles and descriptions of the translated pages, for search results and share cards. */
export const PAGE_META: Record<Exclude<Lang, "en">, Record<(typeof TRANSLATED_PAGES)[number], { title: string; description: string }>> = {
  pt: {
    "/": {
      title: "PoE2 Filters - Filtros de loot grátis para Path of Exile 2, sempre atualizados",
      description: "Filtros de loot grátis para Path of Exile 2: escolha um, veja como fica no jogo, personalize cada regra e mantenha tudo atualizado.",
    },
    "/desktop": {
      title: "App para Windows, Mac e Linux - PoE2 Filters",
      description: "Um app grátis para Windows, Mac e Linux que instala filtros de loot de PoE2 na pasta do jogo e os mantém atualizados em segundo plano.",
    },
    "/guide": {
      title: "Como instalar um filtro de loot no Path of Exile 2 e qual rigor escolher - PoE2 Filters",
      description: "Instale um filtro de loot de PoE2 no Windows, Mac, Linux, Steam Deck, PlayStation ou Xbox, escolha o rigor certo e mantenha seu filtro atualizado. Passos simples e respostas diretas.",
    },
    "/lootsync": {
      title: 'LootSync: um filtro de loot de PoE2 que muda conforme você sobe de nível - PoE2 Filters',
      description: 'Escolha qualquer filtro de loot de Path of Exile 2 uma vez. O app gratuito para PC o mantém atualizado e muda o rigor quando você sai da campanha e entra nos mapas. Como funciona e como fica dentro das regras da GGG.',
    },
  },
  es: {
    "/": {
      title: "PoE2 Filters - Filtros de loot gratis para Path of Exile 2, siempre al día",
      description: "Filtros de loot gratis para Path of Exile 2: elige uno, mira cómo se ve en el juego, personaliza cada regla y mantenlo al día.",
    },
    "/desktop": {
      title: "App para Windows, Mac y Linux - PoE2 Filters",
      description: "Una app gratis para Windows, Mac y Linux que instala filtros de loot de PoE2 en la carpeta del juego y los mantiene al día en segundo plano.",
    },
    "/guide": {
      title: "Cómo instalar un filtro de loot en Path of Exile 2 y qué nivel de rigor elegir - PoE2 Filters",
      description: "Instala un filtro de loot de PoE2 en Windows, Mac, Linux, Steam Deck, PlayStation o Xbox, elige el nivel de rigor adecuado y mantén tu filtro al día. Pasos claros y respuestas directas.",
    },
    "/lootsync": {
      title: 'LootSync: un filtro de botín de PoE2 que cambia según subes de nivel - PoE2 Filters',
      description: 'Elige cualquier filtro de botín de Path of Exile 2 una vez. La app gratuita de escritorio lo mantiene al día y cambia su rigor al pasar de la campaña a los mapas. Cómo funciona y cómo respeta las reglas de GGG.',
    },
  },
  de: {
    "/": {
      title: "PoE2 Filters - Kostenlose Lootfilter für Path of Exile 2, immer aktuell",
      description: "Kostenlose Lootfilter für Path of Exile 2: einen auswählen, wie im Spiel ansehen, jede Regel anpassen und aktuell halten.",
    },
    "/desktop": {
      title: "Desktop-App für Windows, Mac und Linux - PoE2 Filters",
      description: "Eine kostenlose App für Windows, Mac und Linux, die PoE2-Lootfilter in deinen Spielordner legt und sie im Hintergrund aktuell hält.",
    },
    "/guide": {
      title: "Lootfilter in Path of Exile 2 installieren und die richtige Strenge wählen - PoE2 Filters",
      description: "Einen PoE2-Lootfilter unter Windows, Mac, Linux, Steam Deck, PlayStation oder Xbox installieren, die passende Strenge wählen und den Filter aktuell halten. Klare Schritte und Antworten.",
    },
    "/lootsync": {
      title: 'LootSync: ein PoE2-Lootfilter, der sich beim Leveln anpasst - PoE2 Filters',
      description: 'Wähle einmal einen beliebigen Lootfilter für Path of Exile 2. Die kostenlose Desktop-App hält ihn aktuell und ändert seine Strenge beim Wechsel von der Kampagne in die Maps. So funktioniert es, und so bleibt es innerhalb der GGG-Regeln.',
    },
  },
  ru: {
    "/": {
      title: "PoE2 Filters - Бесплатные фильтры лута для Path of Exile 2, всегда актуальные",
      description: "Бесплатные фильтры лута для Path of Exile 2: выберите фильтр, посмотрите, как он выглядит в игре, настройте любое правило и держите его актуальным.",
    },
    "/desktop": {
      title: "Приложение для Windows, Mac и Linux - PoE2 Filters",
      description: "Бесплатное приложение для Windows, Mac и Linux, которое кладёт фильтры лута PoE2 в папку игры и обновляет их в фоне.",
    },
    "/guide": {
      title: "Как установить фильтр лута в Path of Exile 2 и какую строгость выбрать - PoE2 Filters",
      description: "Установка фильтра лута PoE2 на Windows, Mac, Linux, Steam Deck, PlayStation и Xbox, выбор строгости и обновление фильтра. Простые шаги и ответы.",
    },
    "/lootsync": {
      title: 'LootSync: лут-фильтр PoE2, который меняется по мере прокачки - PoE2 Filters',
      description: 'Выберите любой лут-фильтр для Path of Exile 2 один раз. Бесплатное приложение обновляет его и меняет строгость при переходе из кампании в карты. Как это работает и как соблюдаются правила GGG.',
    },
  },
  ko: {
    "/": {
      title: "PoE2 Filters - 무료 패스 오브 엑자일 2 아이템 필터, 항상 최신 상태",
      description: "패스 오브 엑자일 2용 무료 아이템 필터: 필터를 고르고, 게임에서 어떻게 보일지 미리 보고, 모든 규칙을 바꾸고, 항상 최신으로 유지하세요.",
    },
    "/desktop": {
      title: "Windows, Mac, Linux용 데스크톱 앱 - PoE2 Filters",
      description: "PoE2 아이템 필터를 게임 폴더에 설치하고 백그라운드에서 최신 상태로 유지하는 Windows, Mac, Linux용 무료 앱입니다.",
    },
    "/guide": {
      title: "패스 오브 엑자일 2 아이템 필터 설치 방법과 엄격도 고르기 - PoE2 Filters",
      description: "Windows, Mac, Linux, 스팀 덱, 플레이스테이션, Xbox에서 PoE2 아이템 필터를 설치하고, 알맞은 엄격도를 고르고, 필터를 최신으로 유지하는 방법. 쉬운 단계와 답변.",
    },
    "/lootsync": {
      title: 'LootSync: 레벨에 맞춰 바뀌는 PoE2 루트 필터 - PoE2 Filters',
      description: 'Path of Exile 2 루트 필터를 한 번만 고르세요. 무료 데스크톱 앱이 필터를 최신으로 유지하고 캠페인에서 지도로 넘어갈 때 엄격도를 바꿔 줍니다. 작동 방식과 GGG 규정을 지키는 방법을 설명합니다.',
    },
  },
};
