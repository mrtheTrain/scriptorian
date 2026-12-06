import { useEffect, useState } from "react";

export type AsyncState<T> = { data?: T; error?: Error; loading: boolean };

/** Runs `load` whenever `deps` change and tracks its result. Stale results are dropped. */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({ loading: true });

  useEffect(() => {
    let live = true;
    setState({ loading: true });
    load().then(
      (data) => live && setState({ data, loading: false }),
      (error: Error) => live && setState({ error, loading: false }),
    );
    return () => {
      live = false;
    };
  }, deps);

  return state;
}
