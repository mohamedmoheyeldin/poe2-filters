/**
 * What's new in the desktop app, newest first: shown on /desktop/whats-new, which the app's
 * "What's new in the app" button opens. Add a release at the top; `build` is the installer's number.
 */
export interface AppRelease { name: string; build: string; date: string; /** As shown. */ summary: string; changes: string[]; note?: string }

export const APP_RELEASES: AppRelease[] = [
  {
    name: "Beta V1",
    build: "0.3.0",
    date: "December 2026",
    summary: "The app now looks like the website and installs any filter from poe2filters.com.",
    changes: [
      "A new look that matches the website.",
      "Three clear pages: Filters, Settings, and About & updates.",
      "Install any filter from poe2filters.com: the site's own filters, community filters, and share links from the editor.",
      "Every filter you install is kept up to date for you.",
      "The app updates itself in the background. No more downloading new versions by hand.",
      "NeverSink's filters are installed exactly as NeverSink makes them.",
    ],
    note: "Coming from the first version (0.1.0)? Download Beta V1 once by hand. After that, updates install by themselves.",
  },
  {
    name: "First version",
    build: "0.1.0",
    date: "December 6, 2026",
    summary: "The first public build.",
    changes: [
      "Finds your Path of Exile 2 filter folder and installs NeverSink's filters into it.",
      "Pick a filter style and a strictness, and the app keeps that filter up to date.",
    ],
  },
];
