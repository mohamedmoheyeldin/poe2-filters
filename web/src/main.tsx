import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./styles/globals.css";
import { installErrorReporting } from "@shared/client-errors";
import { installForgedSelects } from "@shared/forged-select";
import { ErrorBoundary } from "@/components/poe2/error-boundary";
import { basePath, isTranslated, lang, locale } from "@/i18n";

// Every <select> opens the site's own dark gold list, not the browser's menu.
installForgedSelects();
// Errors nothing caught go to the site's own log (admin page), never to a third party.
installErrorReporting("site");

// Small path router: the Worker serves this app for these routes (cloud/src/index.ts).
const routes: [RegExp, React.LazyExoticComponent<() => React.JSX.Element>][] = [
  [/^\/(index\.html)?$/, lazy(() => import("./pages/home"))],
  [/^\/design\/?$/, lazy(() => import("./pages/design"))],
  [/^\/design-system\/?$/, lazy(() => import("./pages/design-system"))],
  [/^\/filters\/?$/, lazy(() => import("./pages/filters"))],
  [/^\/f\/[^/]+\/?$/, lazy(() => import("./pages/filter"))],
  [/^\/charts\/?$/, lazy(() => import("./pages/charts"))],
  [/^\/desktop\/?$/, lazy(() => import("./pages/desktop"))],
  [/^\/desktop\/whats-new\/?$/, lazy(() => import("./pages/desktop-whats-new"))],
  [/^\/console\/?$/, lazy(() => import("./pages/console"))],
  [/^\/about\/?$/, lazy(() => import("./pages/about"))],
  [/^\/guide\/?$/, lazy(() => import("./pages/guide"))],
  [/^\/lootsync\/?$/, lazy(() => import("./pages/lootsync"))],
  [/^\/publish\/?$/, lazy(() => import("./pages/publish"))],
  [/^\/publisher\/?$/, lazy(() => import("./pages/publisher-me"))],
  [/^\/p\/[^/]+\/?$/, lazy(() => import("./pages/publisher"))],
  [/^\/admin\/?$/, lazy(() => import("./pages/admin"))],
  [/^\/contact(\.html)?\/?$/, lazy(() => import("./pages/contact"))],
  [/^\/privacy(\.html)?\/?$/, lazy(() => import("./pages/privacy"))],
  [/^\/terms(\.html)?\/?$/, lazy(() => import("./pages/terms"))],
  [/^\/embed\/preview\/?$/, lazy(() => import("./pages/embed-preview"))],
];
const NotFound = lazy(() => import("./pages/not-found"));

// /pt/guide is the guide in Portuguese (cloud/src/shared/i18n.ts): same page, other words.
document.documentElement.lang = locale;

function App() {
  const path = basePath;
  const known = lang === "en" || isTranslated(path);
  const Page = (known && routes.find(([re]) => re.test(path))?.[1]) || NotFound;
  return (
    <ErrorBoundary>
      <Suspense fallback={<p className="p-10 text-center text-tertiary">Loading…</p>}>
        <Page />
      </Suspense>
    </ErrorBoundary>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
