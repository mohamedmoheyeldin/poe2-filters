/**
 * The friendly screen when a page crashes, instead of a blank page. The error is sent to the
 * site's own log (shared/client-errors.ts) and listed on the admin page. Deliberately plain: it
 * doesn't use the site's header or footer, in case those are what broke.
 */
import { Component, type ErrorInfo, type ReactNode } from "react";
import { reportError } from "@shared/client-errors";
import { Button } from "@/components/base/buttons/button";
import { EmberSigil } from "./states";

/** A page's code file that's gone: the site was updated while this tab was open. */
const isStaleChunk = (e: unknown) => /dynamically imported module|Loading chunk|Importing a module script failed|error loading dynamically/i.test(String((e as Error)?.message ?? e));

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    // A stale page after an update fixes itself with one reload; only count it, once per tab.
    if (isStaleChunk(error) && !sessionStorage.getItem("poe2f.reloaded")) {
      sessionStorage.setItem("poe2f.reloaded", "1");
      location.reload();
      return;
    }
    reportError(error, "site", (info.componentStack ?? "").trim().split("\n")[0]?.trim());
  }

  render() {
    if (!this.state.error) return this.props.children;
    const stale = isStaleChunk(this.state.error);
    return (
      <main className="flex min-h-screen items-center justify-center bg-primary p-6">
        <div role="alert" className="p2-plate flex max-w-lg flex-col items-center gap-4 rounded-xl border border-secondary bg-secondary p-8 text-center">
          <EmberSigil className="size-12" />
          <h1 className="font-display text-display-xs text-primary">{stale ? "The site was just updated" : "Something broke on this page"}</h1>
          <p className="text-md text-tertiary">
            {stale
              ? "Reload to get the newest version."
              : "It's been logged so it can be fixed. Reloading usually helps. Your filters and settings are safe in this browser."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="lg" onClick={() => location.reload()}>Reload</Button>
            <Button size="lg" color="secondary" href="/">Home page</Button>
          </div>
        </div>
      </main>
    );
  }
}
