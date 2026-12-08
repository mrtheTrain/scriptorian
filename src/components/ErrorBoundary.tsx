import { Component, type ErrorInfo, type ReactNode } from "react";

/** A page's code chunk failed to load: usually a tab left open across a deploy. */
const isChunkError = (e: unknown) => /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|ChunkLoadError|error loading dynamically/i.test(String((e as Error)?.message ?? e));

const RELOAD_KEY = "scriptorian:chunk-reload";

/**
 * Keeps one page's error from blanking the whole app: the header stays and the reader gets a gentle
 * message. When a page's code is missing after a deploy, it reloads once to fetch the new version.
 * Mount it with key={pathname} so moving to another page starts fresh.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("Page error:", error, info.componentStack);
    if (isChunkError(error)) {
      try {
        const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
        if (Date.now() - last > 30_000) {
          sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
          location.reload();
        }
      } catch {
        // Storage blocked: don't risk a reload loop.
      }
    }
  }

  render() {
    if (this.state.error === null) return this.props.children;
    const chunk = isChunkError(this.state.error);
    return (
      <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center dark:border-amber-900/50 dark:bg-amber-950/30">
        <p className="font-display text-xl font-semibold">{chunk ? "Scriptorian has been updated" : "Something went wrong on this page"}</p>
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
          {chunk ? "Reload to get the newest version." : "The rest of Scriptorian is fine. Try again, or go back to the library."}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <button onClick={() => (chunk ? location.reload() : this.setState({ error: null }))} className="rounded-full bg-amber-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-amber-700">
            {chunk ? "Reload" : "Try again"}
          </button>
          <a href="/" className="rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800">
            Library
          </a>
        </div>
      </div>
    );
  }
}
