/**
 * Light markup for translated text, so a sentence keeps its bold words and links in every language:
 *   **Keep my edits**        bold (names of buttons and menus)
 *   `Documents/My Games`     a path or command
 *   [GitHub](https://...)    a link
 */
import { Fragment, type ReactNode } from "react";

const TOKEN = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** A path or command: may wrap after a slash or backslash, never in the middle of a word. */
export const Code = ({ text }: { text: string }) => (
  <code className="rounded bg-secondary px-1">
    {text.split(/(?<=\S[\\/])/).map((part, i) => <span key={i}>{i > 0 && <wbr />}{part}</span>)}
  </code>
);

export function rich(text: string, boldClass = "text-primary"): ReactNode {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index! > at) out.push(text.slice(at, m.index));
    if (m[1]) out.push(<b className={boldClass}>{m[1]}</b>);
    else if (m[2]) out.push(<Code text={m[2]} />);
    else out.push(<a className="underline hover:text-primary" href={m[4]}>{m[3]}</a>);
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return <>{out.map((n, i) => <Fragment key={i}>{n}</Fragment>)}</>;
}
