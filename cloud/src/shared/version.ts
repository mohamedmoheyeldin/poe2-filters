import { APP_RELEASES } from "./app-releases";

/**
 * Version names players see. Only names, never build numbers ("0.3.0"): Eldin, 2026-12-09.
 * The website and the desktop app are tracked apart, since they can move on at different times.
 */

/** The website's release name, shown in the footer and on /about. Change it here for a new site release. */
export const SITE_VERSION = "Beta V6.1";

/**
 * The desktop app's release name: the newest entry of app-releases.ts. The app shows the same name
 * (RELEASE_NAME in src-tauri/src/main.rs); scripts/check-versions.mjs checks that the two, and the
 * build number in tauri.conf.json, match.
 */
export const APP_VERSION = APP_RELEASES[0]!.name;
