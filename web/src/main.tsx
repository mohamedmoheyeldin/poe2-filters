import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./styles/globals.css";

// Small path router: the Worker serves this app for these routes (cloud/src/index.ts).
const routes: [RegExp, React.LazyExoticComponent<() => React.JSX.Element>][] = [
  [/^\/(index\.html)?$/, lazy(() => import("./pages/home"))],
  [/^\/design-system\/?$/, lazy(() => import("./pages/design-system"))],
  [/^\/filters\/?$/, lazy(() => import("./pages/filters"))],
  [/^\/f\/[^/]+\/?$/, lazy(() => import("./pages/filter"))],
  [/^\/charts\/?$/, lazy(() => import("./pages/charts"))],
  [/^\/about\/?$/, lazy(() => import("./pages/about"))],
  [/^\/publish\/?$/, lazy(() => import("./pages/publish"))],
  [/^\/publisher\/?$/, lazy(() => import("./pages/publisher-me"))],
  [/^\/p\/[^/]+\/?$/, lazy(() => import("./pages/publisher"))],
  [/^\/admin\/?$/, lazy(() => import("./pages/admin"))],
  [/^\/contact(\.html)?\/?$/, lazy(() => import("./pages/contact"))],
  [/^\/privacy(\.html)?\/?$/, lazy(() => import("./pages/privacy"))],
  [/^\/terms(\.html)?\/?$/, lazy(() => import("./pages/terms"))],
  [/^\/embed\/preview\/?$/, lazy(() => import("./pages/embed-preview"))],
];

function App() {
  const path = location.pathname;
  const Page = routes.find(([re]) => re.test(path))?.[1];
  if (!Page) {
    return (
      <main className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="font-display text-display-sm text-primary">Page not found</h1>
        <p className="mt-2 text-tertiary">This page doesn't exist. <a className="text-brand-secondary underline" href="/">Go to the home page</a>.</p>
      </main>
    );
  }
  return (
    <Suspense fallback={<p className="p-10 text-center text-tertiary">Loading…</p>}>
      <Page />
    </Suspense>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
