/**
 * A short note about Path of Exile 2 1.0 (11 December 2026) for the home page and /filters.
 * Its wording follows the launch date in shared/lists.ts (LAUNCH_1_0_AT), so it changes by itself.
 * The owner's wording (2026-12-12): every filter supports 1.0 and the Duelist and Shadow classes,
 * and any problem gets fixed as soon as possible (links to /report).
 */
import { LAUNCH_1_0_AT } from "@shared/lists";
import { href, t } from "@/i18n";
import { UI } from "@/i18n/ui";

/** Shown for a month after launch, then it goes away by itself. */
const HIDE_AFTER = LAUNCH_1_0_AT + 30 * 86400 * 1000;

export function LaunchBanner() {
  const now = Date.now();
  if (now >= HIDE_AFTER) return null;
  const out = now >= LAUNCH_1_0_AT;
  return (
    <p role="note" className="max-w-2xl rounded-lg border border-brand bg-brand-primary/10 px-4 py-2.5 text-sm text-secondary">
      <span className="font-semibold text-brand-secondary">{out ? t(UI.launch.after) : t(UI.launch.before)}</span>{" "}
      {out && (
        <>
          {t(UI.launch.text)} {t(UI.launch.fix)}{" "}
          <a className="font-semibold text-brand-secondary underline underline-offset-2 hover:text-brand-secondary_hover" href={href("/report")}>{t(UI.launch.tellMe)}</a>{" "}
          {t(UI.launch.fixSoon)}
        </>
      )}
    </p>
  );
}
