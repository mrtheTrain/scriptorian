import { Link } from "react-router";
import { MessageCircleQuestion } from "lucide-react";
import { useAskAccount } from "../../lib/askAccount";
import { useAuth } from "../../lib/auth";
import { useConversation } from "../../lib/conversation";
import { isAskConfigured } from "../../lib/firebase";

/** Whether to offer the companion: it is set up, and the reader hasn't turned it off. */
export function useCanAsk(): boolean {
  const { user } = useAuth();
  const { settings } = useAskAccount(user?.uid);
  return isAskConfigured && (!user || settings?.enabled === true);
}

/** The companion's page, about one thing ("word:faith") or with a question already typed. */
export const askPath = ({ about, heading, q }: { about?: string; /** What to call it, when the item doesn't say (a root's own spelling). */ heading?: string; q?: string }) => {
  const params = new URLSearchParams();
  if (about) params.set("about", about);
  if (heading) params.set("as", heading);
  if (q) params.set("q", q);
  return `/ask${params.size ? `?${params}` : ""}`;
};

/** "Ask" beside "Connect" on the page of a word, a root or a name. */
export function AskLink({ item, heading, name }: { item: string | null; heading?: string; /** For a screen reader. */ name: string }) {
  if (!useCanAsk() || !item) return null;
  return (
    <Link
      to={askPath({ about: item, heading })}
      aria-label={`Ask about ${name}`}
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-stone-300 px-2.5 py-1 text-xs font-semibold hover:border-amber-400 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-stone-800"
    >
      <MessageCircleQuestion aria-hidden className="size-3.5 text-amber-700 dark:text-amber-400" />
      Ask
    </Link>
  );
}

/** The way back to an answer, on a page one of its citations opened. */
export function AnswerPill({ onOpen, className = "" }: { /** Opens the panel; a link to the companion's page without it. */ onOpen?: () => void; className?: string }) {
  if (!useConversation()) return null;
  const look =
    "pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full border border-amber-300 bg-white/95 px-4 text-sm font-semibold whitespace-nowrap shadow-lg backdrop-blur hover:bg-amber-50 dark:border-amber-800 dark:bg-stone-900/95 dark:hover:bg-stone-800";
  const inside = (
    <>
      <MessageCircleQuestion aria-hidden className="size-4 text-amber-700 dark:text-amber-400" /> Back to your answer
    </>
  );
  return (
    <div className={`connect-pill pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex justify-center px-16 md:bottom-6 ${className}`}>
      {onOpen ? (
        <button onClick={onOpen} className={look}>
          {inside}
        </button>
      ) : (
        <Link to="/ask" className={look}>
          {inside}
        </Link>
      )}
    </div>
  );
}
