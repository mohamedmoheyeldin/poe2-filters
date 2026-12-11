import { localPath } from "@shared/i18n";
import { isTranslated, LANGS, type Lang } from "@/i18n";

/**
 * The same page in another language (that language's home page when this page isn't translated),
 * keeping the #part. Null for anything that isn't one of the site's languages.
 */
export function langSwitchUrl(l: string, basePath: string, here: { origin: string; hash: string }): string | null {
  if (!(LANGS as readonly string[]).includes(l)) return null;
  const url = new URL(localPath(isTranslated(basePath) ? basePath : "/", l as Lang), here.origin);
  url.hash = here.hash;
  return url.href;
}
