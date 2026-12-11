/**
 * Light markup for translated text, so a sentence keeps its bold words and links in every language:
 *   **Keep my edits**        bold (names of buttons and menus)
 *   `Documents/My Games`     a path or command
 *   [GitHub](https://...)    a link
 */
import { Fragment, type ReactNode } from "react";

type Token = { end: number; bold?: string; code?: string; link?: { label: string; href: string } };

/** The markup token that starts at `at`, if there is one. A plain scan: no pattern that can get slow on odd text. */
function tokenAt(text: string, at: number): Token | null {
  if (text.startsWith("**", at)) {
    const close = text.indexOf("*", at + 2);
    return close > at + 2 && text[close + 1] === "*" ? { end: close + 2, bold: text.slice(at + 2, close) } : null;
  }
  if (text[at] === "`") {
    const close = text.indexOf("`", at + 1);
    return close > at + 1 ? { end: close + 1, code: text.slice(at + 1, close) } : null;
  }
  if (text[at] === "[") {
    const close = text.indexOf("]", at + 1);
    if (close <= at + 1 || text[close + 1] !== "(") return null;
    let end = close + 2;
    while (end < text.length && text[end] !== ")" && !/\s/.test(text[end])) end++;
    return text[end] === ")" && end > close + 2 ? { end: end + 1, link: { label: text.slice(at + 1, close), href: text.slice(close + 2, end) } } : null;
  }
  return null;
}

/** A path or command: may wrap after a slash or backslash, never in the middle of a word. */
export const Code = ({ text }: { text: string }) => (
  <code className="rounded bg-secondary px-1">
    {text.split(/(?<=\S[\\/])/).map((part, i) => <span key={i}>{i > 0 && <wbr />}{part}</span>)}
  </code>
);

export function rich(text: string, boldClass = "text-primary"): ReactNode {
  const out: ReactNode[] = [];
  let at = 0;
  let i = 0;
  while (i < text.length) {
    const t = tokenAt(text, i);
    if (!t) { i++; continue; }
    if (i > at) out.push(text.slice(at, i));
    if (t.bold) out.push(<b className={boldClass}>{t.bold}</b>);
    else if (t.code) out.push(<Code text={t.code} />);
    else if (t.link) out.push(<a className="underline hover:text-primary" href={t.link.href}>{t.link.label}</a>);
    at = i = t.end;
  }
  if (at < text.length) out.push(text.slice(at));
  return <>{out.map((n, i) => <Fragment key={i}>{n}</Fragment>)}</>;
}
