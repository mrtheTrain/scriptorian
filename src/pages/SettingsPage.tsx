import { useAuth } from "../lib/auth";
import { DAILY_LIMIT, saveAskSettings, useAskAccount } from "../lib/askAccount";
import { isAskConfigured } from "../lib/firebase";
import { CompanionNotice } from "../components/AskPanel";
import { Loading } from "../ui";

export default function SettingsPage() {
  const { available, ready, user, signIn, signOut } = useAuth();
  const { settings, remaining } = useAskAccount(user?.uid);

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

      <section className={card}>
        <h2 className="mb-2 font-display text-xl font-semibold">Your account</h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-stone-700 dark:text-stone-300">Signed in as {user.displayName ?? user.email}</p>
          <button onClick={signOut} className="rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800">
            Sign out
          </button>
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
