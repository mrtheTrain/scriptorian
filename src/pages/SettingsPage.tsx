import { useAuth } from "../lib/auth";
import { DAILY_LIMIT, saveAskSettings, useAskAccount } from "../lib/askAccount";
import { isAskConfigured } from "../lib/firebase";
import { CompanionNotice } from "../components/ask/AskView";
import { Loading, PageTitle } from "../ui";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { User } from "firebase/auth";
import { DeleteCancelled, deleteAccount, exportUserData } from "../lib/account";
import { download } from "../lib/export";
import { Map as MapIcon, MessageCircleQuestion, NotebookPen } from "lucide-react";
import { hasUnsentChanges } from "../lib/firebase";
import { clearStudyMap, saveStudySettings, useStudySettings } from "../lib/study";

export default function SettingsPage() {
  const { available, ready, user, signIn, signOut } = useAuth();
  const { settings, remaining } = useAskAccount(user?.uid);
  const study = useStudySettings(user?.uid);
  const [leaving, setLeaving] = useState<"no" | "checking" | "unsent">("no");
  const [clearing, setClearing] = useState<"idle" | "confirm" | "busy" | "done" | "failed">("idle");

  if (!available) return <p className="text-stone-600 dark:text-stone-400">Sign-in isn't set up on this copy of Scriptorian, so there's nothing to set here.</p>;
  if (!ready) return <Loading />;
  if (!user) {
    return (
      <div className="space-y-3">
        <PageTitle>Settings</PageTitle>
        <h1 className="font-display text-3xl font-semibold">Settings</h1>
        <p className="text-stone-700 dark:text-stone-300">Sign in to see your settings.</p>
        <button onClick={signIn} className="rounded-full bg-amber-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-amber-700">
          Sign in
        </button>
      </div>
    );
  }

  // Signing out removes this device's copy, so anything the account doesn't have yet would be lost with it.
  const leave = async () => {
    setLeaving("checking");
    if (await hasUnsentChanges()) return setLeaving("unsent");
    await signOut();
    setLeaving("no");
  };

  const card = "rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900";
  return (
    <div className="space-y-6">
      <PageTitle>Settings</PageTitle>
      <h1 className="font-display text-3xl font-semibold">Settings</h1>

      <nav aria-label="Your study" className="grid grid-cols-2 gap-3">
        <Link to="/notebook" className="col-span-2 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 font-semibold hover:border-amber-400 dark:border-amber-900/50 dark:bg-amber-950/30">
          <NotebookPen aria-hidden className="size-5 text-amber-700 dark:text-amber-400" /> Your notebook
          <span className="ml-auto text-sm font-normal text-stone-600 max-sm:hidden dark:text-stone-400">Notes, highlights and connections</span>
        </Link>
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
          <button onClick={leave} disabled={leaving === "checking"} className="rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800">
            {leaving === "checking" ? "Signing out…" : "Sign out"}
          </button>
        </div>
        {leaving === "unsent" && (
          <div role="alert" className="mt-3 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900/60 dark:bg-amber-950/30">
            <p>Some of what you've saved is only on this device: it hasn't reached your account yet, perhaps because you're offline. Signing out now would lose it.</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setLeaving("no")} className="rounded-full bg-amber-700 px-4 py-1.5 font-semibold text-white hover:bg-amber-800">
                Stay signed in
              </button>
              <button onClick={() => signOut().finally(() => setLeaving("no"))} className="rounded-full px-3 py-1.5 font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/40">
                Sign out anyway
              </button>
            </div>
          </div>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-2 font-display text-xl font-semibold">Study plans</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">Read a volume or a book a little each day, with your progress and streak.</p>
        <Link to="/plans" className="mt-2 inline-block font-medium text-amber-700 hover:underline dark:text-amber-400">
          Your study plans →
        </Link>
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

      <ExportData user={user} />
      <DeleteAccount user={user} />
    </div>
  );
}

/** Deleting the account and everything in it, after a confirmation and a fresh sign-in. */
/** Downloads everything the reader has stored as one JSON file. */
function ExportData({ user }: { user: User }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const run = async () => {
    setState("busy");
    try {
      const data = await exportUserData(user.uid, user.email);
      download(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `scriptorian-my-data-${new Date().toISOString().slice(0, 10)}.json`);
      setState("done");
    } catch {
      setState("error");
    }
  };
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
      <h2 className="mb-2 font-display text-xl font-semibold">Your data</h2>
      <p className="text-sm text-stone-600 dark:text-stone-400">
        Download everything Scriptorian keeps for you (notes, highlights, connections, study plans, chapters read, words looked up, what you're learning in Play, saved questions and settings) as one file.
      </p>
      <button onClick={run} disabled={state === "busy"} className="mt-3 rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60 dark:bg-amber-600">
        {state === "busy" ? "Preparing…" : "Download my data"}
      </button>
      <span aria-live="polite" className="ml-3 text-sm text-stone-500">
        {state === "done" ? "Downloaded." : state === "error" ? "Couldn't download; try again." : ""}
      </span>
    </section>
  );
}

function DeleteAccount({ user }: { user: User }) {
  const navigate = useNavigate();
  const [state, setState] = useState<"idle" | "confirm" | "busy" | "cancelled" | "failed">("idle");
  const button = "rounded-full px-4 py-1.5 text-sm font-semibold";

  const confirm = async () => {
    setState("busy");
    try {
      await deleteAccount(user);
      navigate("/", { replace: true, state: { accountDeleted: true } });
    } catch (e) {
      setState(e instanceof DeleteCancelled ? "cancelled" : "failed");
    }
  };

  return (
    <section className="rounded-2xl border border-red-200 bg-white p-5 dark:border-red-900/60 dark:bg-stone-900">
      <h2 className="mb-2 font-display text-xl font-semibold">Delete my account</h2>
      <div className="space-y-3 text-sm text-stone-700 dark:text-stone-300">
        <p>
          This removes your notes, highlights and connections, your study plans and study map, what you're learning in Play, your saved questions and answers, your settings and your sign-in account from Scriptorian. Reading stays open to
          everyone, and you can sign in again later to start fresh.
        </p>
        {state === "confirm" || state === "busy" ? (
          <div role="alert" className="space-y-3 rounded-xl bg-red-50 p-3 text-red-900 dark:bg-red-950/40 dark:text-red-100">
            <p className="font-semibold">Delete your account and everything in it? This can't be undone.</p>
            <p>To make sure it's you, Google will ask you to sign in once more.</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={confirm} disabled={state === "busy"} className={`${button} bg-red-700 text-white hover:bg-red-800 disabled:opacity-60`}>
                {state === "busy" ? "Deleting…" : "Delete my account"}
              </button>
              <button onClick={() => setState("idle")} disabled={state === "busy"} className={`${button} hover:bg-red-100 dark:hover:bg-red-900/40`}>
                Keep it
              </button>
            </div>
          </div>
        ) : (
          <>
            <button onClick={() => setState("confirm")} className={`${button} border border-red-300 text-red-800 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/40`}>
              Delete my account…
            </button>
            {state === "cancelled" && <p aria-live="polite">Nothing was deleted.</p>}
            {state === "failed" && (
              <p aria-live="polite" className="text-red-800 dark:text-red-300">
                Your account couldn't be deleted just now. Please try again; if some of your study data was already removed, trying again finishes the job.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
