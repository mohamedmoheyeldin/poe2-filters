/**
 * One line saying where a filter's currency tiers come from: which league's prices, the source
 * (the price source, credited) and when they were last updated. Shown wherever prices feed a .filter.
 */
import { useEffect, useState } from "react";
import { isPriceSheet, sheetFor, STALE_AFTER, updatedAgo, type PriceSheet } from "@filter/prices";

/** "League, 7 Dec 2026" from a .filter file's header, when the file was built with trade prices. */
export function pricesInFile(text: string | null | undefined): { league: string; date: string } | null {
  const m = text && /sorted by live trade prices \(poe\.ninja, (.+), (\d{1,2} \w{3} \d{4})\)/.exec(text.slice(0, 20000));
  return m ? { league: m[1], date: m[2] } : null;
}

/**
 * `fileText`: the filter file, when the page has it (its header says which prices it was built with).
 * `daily`: the file is rebuilt with fresh prices every day (the site's own filters), so today's sheet applies.
 */
export function PricesNote({ economy, priceRules, prices, className, fileText, daily = true, after }: { economy?: string; priceRules?: unknown; prices?: PriceSheet | null; className?: string; fileText?: string | null; daily?: boolean; /** Replaces "The file is rebuilt with fresh prices every day." */ after?: string }) {
  // Trade prices are opt-in: nothing is said about prices unless the filter uses them.
  const uses = economy === "live" || economy === "hardcore" || (!!priceRules && typeof priceRules === "object" && Object.keys(priceRules).length > 0);
  const [loaded, setLoaded] = useState<PriceSheet | null | undefined>(prices);
  useEffect(() => {
    if (prices !== undefined || !uses) return;
    fetch("/api/prices", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => setLoaded(isPriceSheet(p) ? p : null))
      .catch(() => setLoaded(null));
  }, [prices, uses]);
  if (!uses) return null;
  const cls = className ?? "text-sm text-tertiary";
  const built = pricesInFile(fileText);
  if (built && !daily) {
    return (
      <p className={cls}>
        Currency tiers follow trade prices for the <b className="text-secondary">{built.league}</b> league from{" "}
        <a className="underline" href="">the price source</a>, as of {built.date}, when this version was built.
      </p>
    );
  }
  if (!daily) return null;
  const sheet = sheetFor(prices ?? loaded, economy);
  if (!sheet || !Object.keys(sheet.items).length) {
    return loaded === undefined && prices === undefined ? null : <p className={cls}>Currency tiers: trade prices aren't loaded right now, so NeverSink's tiers are used until they are.</p>;
  }
  const now = Date.now() / 1000;
  return (
    <p className={cls}>
      Currency tiers follow trade prices for the <b className="text-secondary">{sheet.league}</b> league from{" "}
      <a className="underline" href="">the price source</a>, {updatedAgo(sheet.at, now)}. {after ?? "The file is rebuilt with fresh prices every day."}
      {now - sheet.at > STALE_AFTER && <> the price source hasn't answered for a while, so these may be out of date.</>}
    </p>
  );
}
