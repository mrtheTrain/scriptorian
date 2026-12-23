import { useAuth } from "./auth";
import { keep, letGo, usePracticeOf, type How } from "./practice";

/** What the reader is learning at /play, signed in or not, and how to change it. `items` is null until it has been read. */
export function usePractice() {
  const { user, ready } = useAuth();
  const uid = user?.uid;
  const items = usePracticeOf(uid);
  return {
    items: ready ? items : null,
    keep: (item: string, how: How, first?: number) => keep(uid, item, how, first),
    letGo: (gone: string[]) => letGo(uid, gone),
  };
}
