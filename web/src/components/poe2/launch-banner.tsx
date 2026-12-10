/**
 * A short note about Path of Exile 2 1.0 (11 December 2026) for the home page and /filters.
 * Its wording follows the launch date in shared/lists.ts (LAUNCH_1_0_AT), so it changes by itself.
 * Eldin's wording (2026-12-08): say we're working on making sure the filters support 1.0, and
 * promise nothing about when version of the rules.
 */
import { LAUNCH_1_0_AT } from "@shared/lists";
import { t } from "@/i18n";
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
      {t(UI.launch.text)}
    </p>
  );
}
