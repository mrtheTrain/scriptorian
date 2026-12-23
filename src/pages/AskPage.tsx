import { useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useAskView } from "../components/ask/AskView";
import { useAskAccount } from "../lib/askAccount";
import type { AskScope } from "../lib/askSources";
import { useAuth } from "../lib/auth";
import { useConversation } from "../lib/conversation";
import { useChromeHidden } from "../lib/chrome";
import { isAskConfigured } from "../lib/firebase";
import { itemLabel, itemPath, parseItem } from "../lib/notebook";
import { Loading, PageTitle } from "../ui";

const EVERYWHERE: AskScope = { kind: "all", heading: "the scriptures" };

/** What `?about=` names: a word, a root or a name, or "all" to begin anew. Verses are asked about beside their chapter. */
function scopeFrom(params: URLSearchParams): AskScope | null {
  const item = params.get("about") ?? "";
  if (item === "all") return EVERYWHERE;
  const kind = parseItem(item)?.kind;
  return kind && kind !== "verse" ? { kind: "item", item, heading: params.get("as")?.slice(0, 80) || itemLabel(item) } : null;
}

/** The study companion on its own page: about a word, a root or a name, or all the scriptures. */
export default function AskPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { ready, user } = useAuth();
  const { settings } = useAskAccount(user?.uid);
  const conversation = useConversation();
  const barHidden = useChromeHidden();
  const query = params.toString();
  const about = useMemo(() => scopeFrom(new URLSearchParams(query)), [query]);
  const draft = params.get("q")?.slice(0, 500) ?? "";
  // Opened plainly, the page goes on with whatever is being talked about.
  const { title, body, footer } = useAskView({ scope: about ?? EVERYWHERE, resume: !about && !draft && conversation !== null, draft, onConnect: () => navigate("/notebook/connect") });

  if (!isAskConfigured) return <p className="text-stone-600 dark:text-stone-400">The study companion isn't set up on this copy of Scriptorian.</p>;
  if (!ready) return <Loading />;
  return (
    <div className="space-y-5">
      <header className="space-y-1.5">
        <PageTitle>{`Ask about ${title}`}</PageTitle>
        <h1 className="font-display text-3xl font-semibold">Ask about {title}</h1>
        <p className="text-stone-700 dark:text-stone-300">
          The study companion answers from the scriptures, Webster's 1828 dictionary and the Hebrew and Greek, and links everything it rests on.
          {about?.kind === "item" && (
            <>
              {" "}
              <Link to={itemPath(about.item)} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
                See its page
              </Link>
            </>
          )}
        </p>
      </header>
      {!user || settings?.enabled !== false ? (
        <>
          <div aria-live="polite">{body}</div>
          {footer && (
            <div
              className={`sticky rounded-2xl border border-stone-200 bg-white p-3 shadow-lg transition-[bottom] md:bottom-4 dark:border-stone-800 dark:bg-stone-900 ${barHidden ? "bottom-[calc(0.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(4.25rem+env(safe-area-inset-bottom))]"}`}
            >
              {footer}
            </div>
          )}
        </>
      ) : (
        <p className="text-stone-700 dark:text-stone-300">
          The companion is turned off. You can turn it back on in{" "}
          <Link to="/settings" className="font-semibold underline">
            Settings
          </Link>
          .
        </p>
      )}
    </div>
  );
}
