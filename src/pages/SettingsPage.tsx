import { useAuth } from "../lib/auth";
import { DAILY_LIMIT, saveAskSettings, useAskAccount } from "../lib/askAccount";
import { isAskConfigured } from "../lib/firebase";
import { CompanionNotice } from "../components/AskPanel";
import { Loading } from "../ui";
import { useState } from "react";
import { Link } from "react-router";
import { Map as MapIcon, MessageCircleQuestion } from "lucide-react";
import { clearStudyMap, saveStudySettings, useStudySettings } from "../lib/study";

export default function SettingsPage() {
  const { available, ready, user, signIn, signOut } = useAuth();
  const { settings, remaining } = useAskAccount(user?.uid);
  const study = useStudySettings(user?.uid);
  const [clearing, setClearing] = useState<"idle" | "confirm" | "busy" | "done" | "failed">("idle");

  if (!available) return <p className="text-stone-600 dark:text-stone-400">Sign-in isn't set up on this copy of Scriptorian, so there's nothing to set here.</p>;
  if (!ready) return <Loading />;
  if (!user) {
    return (
      <div className="space-y-3">
        <h1 className="font-display text-3xl font-semibold">Settings</h1>
        <p className="text-stone-700 dark:text-stone-300">Sign in to see your settings.</p>
        <button onClick={signIn} className="rounded-full bg-amber-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-amber-700">
          Sign in
        </button>
      </div>
    );
  }

  const card = "rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900";
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Settings</h1>

      <nav aria-label="Your study" className="grid grid-cols-2 gap-3">
        <Link to="/insights/me" className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 font-semibold hover:border-amber-400 dark:border-amber-900/50 dark:bg-amber-950/30">
          <MapIcon aria-hidden className="size-5 text-amber-700 dark:text-amber-400" /> Your study map
        </Link>
        <Link to="/my-questions" className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 font-semibold hover:border-amber-400 dark:border-amber-900/50 dark:bg-amber-950/30">
          <MessageCircleQuestion aria-hidden className="size-5 text-amber-700 dark:text-amber-400" /> Your questions
        </Link>
      </nav>

      <section className={card}>
        <h2 className="mb-2 font-display text-xl font-semibold">Your account</h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-stone-700 dark:text-stone-300">Signed in as {user.displayName ?? user.email}</p>
          <button onClick={signOut} className="rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800">
            Sign out
          </button>
        </div>
      </section>

      <section className={card}>
        <h2 className="mb-2 font-display text-xl font-semibold">Study map</h2>
        <div className="space-y-3 text-sm text-stone-700 dark:text-stone-300">
          <p>
            Scriptorian can keep a private map of the chapters you open and the words you look up, shown on{" "}
            <Link to="/insights/me" className="font-semibold text-amber-700 hover:underline dark:text-amber-400">
              your study map
            </Link>
            . Only you can see it.
          </p>
          {study && (
            <label className="flex items-center gap-3 text-base">
              <input type="checkbox" checked={study.track} onChange={(e) => saveStudySettings(user.uid, { track: e.target.checked })} className="size-4 accent-amber-600" />
              Keep my study map
            </label>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {clearing === "confirm" ? (
              <>
                <span>Delete your whole study map? This can't be undone.</span>
                <button
                  onClick={async () => {
                    setClearing("busy");
                    try {
                      await clearStudyMap(user.uid);
                      setClearing("done");
                    } catch {
                      setClearing("failed");
                    }
                  }}
                  className="rounded-full bg-red-700 px-3 py-1 text-sm font-semibold text-white hover:bg-red-800"
                >
                  Delete it
                </button>
                <button onClick={() => setClearing("idle")} className="rounded-full px-3 py-1 text-sm hover:bg-stone-100 dark:hover:bg-stone-800">
                  Keep it
                </button>
              </>
            ) : (
              <button
                onClick={() => setClearing("confirm")}
                disabled={clearing === "busy"}
                className="rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800"
              >
                {clearing === "busy" ? "Clearing…" : clearing === "done" ? "Cleared" : clearing === "failed" ? "Couldn't clear it. Try again" : "Clear my study map"}
              </button>
            )}
          </div>
        </div>
      </section>

      {isAskConfigured && (
        <section className={card}>
          <h2 className="mb-2 font-display text-xl font-semibold">Study companion</h2>
          <div className="space-y-3 text-sm text-stone-700 dark:text-stone-300">
            <CompanionNotice />
            {!settings ? (
              <p className="text-stone-500">Loading…</p>
            ) : (
              <>
                <label className="flex items-center gap-3 pt-1 text-base">
                  <input
                    type="checkbox"
                    checked={settings.enabled}
                    onChange={(e) => saveAskSettings(user.uid, { ...settings, enabled: e.target.checked })}
                    className="size-4 accent-amber-600"
                  />
                  Show “Ask” in the reader
                </label>
                <label className="flex items-center gap-3 text-base">
                  <input
                    type="checkbox"
                    checked={settings.history}
                    onChange={(e) => saveAskSettings(user.uid, { ...settings, history: e.target.checked })}
                    className="size-4 accent-amber-600"
                  />
                  Keep my questions and answers
                </label>
                <p>
                  <Link to="/my-questions" className="font-semibold text-amber-700 hover:underline dark:text-amber-400">
                    See your questions
                  </Link>
                </p>
                <p className="text-stone-500">
                  {remaining} of {DAILY_LIMIT} questions left today.
                </p>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
