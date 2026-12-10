/**
 * The home page story: how PoE2 Filters came to be, told in chapters on a candle-lit line
 * (alternating sides on wide screens, one column on phones). Chapters fade in as they scroll into
 * view; floating embers drift up behind them. Both stay still with "reduce motion".
 * Every chapter is something that really happened: no invented numbers or dates.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";

export interface Chapter {
  id: string;
  kicker: string;
  title: string;
  text: ReactNode;
  image?: { src: string; alt: string; width?: number; height?: number; small?: string };
  action?: { label: string; href: string };
}

function useSeen<T extends HTMLElement>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: "0px 0px -12% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen];
}

function ChapterRow({ c, i }: { c: Chapter; i: number }) {
  const [ref, seen] = useSeen<HTMLLIElement>();
  const right = i % 2 === 1;
  const body = (
    <div className={cx("flex flex-col gap-2", right ? "md:items-start md:text-left" : "md:items-end md:text-right")}>
      <p className="story-kicker">{c.kicker}</p>
      <h3 className="font-display text-lg text-primary">{c.title}</h3>
      <div className="text-md leading-relaxed text-secondary">{c.text}</div>
      {c.action && <div className="mt-1"><Button size="sm" color="secondary" href={c.action.href}>{c.action.label}</Button></div>}
    </div>
  );
  const pic = c.image && (
    <figure className={cx("story-photo max-w-md overflow-hidden rounded-sm border border-secondary", right ? "md:ml-auto" : "")}>
      <img src={c.image.src} alt={c.image.alt} width={c.image.width} height={c.image.height} loading="lazy"
        srcSet={c.image.small ? `${c.image.small} 800w, ${c.image.src} ${c.image.width ?? 1600}w` : undefined} sizes={c.image.small ? "(max-width: 900px) 100vw, 448px" : undefined} className="h-auto max-h-80 w-full object-cover object-top" />
    </figure>
  );
  return (
    <li id={c.id} ref={ref} className={cx("story-row relative grid gap-6 md:grid-cols-2 md:gap-16", seen && "story-seen")}>
      <span className="story-candle" aria-hidden><span className="story-flame" /></span>
      {/* Text on the left for even chapters, on the right for odd ones; the picture takes the other side. */}
      <div className={cx("pl-10 md:pl-0", right && "md:order-2")}>{body}</div>
      <div className={cx("pl-10 md:pl-0", right && "md:order-1")}>{pic}</div>
    </li>
  );
}

export function Story({ chapters, ending }: { chapters: Chapter[]; ending: ReactNode }) {
  return (
    <div className="story relative">
      <div className="story-embers" aria-hidden>
        {Array.from({ length: 18 }, (_, i) => <span key={i} className="story-ember" style={{ left: `${(i * 53) % 100}%`, animationDelay: `${(i * 1.7) % 12}s`, animationDuration: `${10 + (i % 5) * 2}s` }} />)}
      </div>
      <ol className="story-line relative flex flex-col gap-16 md:gap-24">
        {chapters.map((c, i) => <ChapterRow key={c.id} c={c} i={i} />)}
      </ol>
      <div className="relative mt-16 flex flex-col items-center gap-4 text-center">{ending}</div>
    </div>
  );
}
