import { Link } from "react-router";
import { useAuth } from "../../lib/auth";

const CARDS: { to: string; icon: string; title: string; text: string }[] = [
  { to: "/insights/web", icon: "🕸️", title: "Word web", text: "Start from any word and see the words that keep it company, then follow the threads." },
  { to: "/insights/people", icon: "👥", title: "People & places", text: "Who appears with whom, where they went, and the family lines the text records." },
  { to: "/insights/quotations", icon: "🔗", title: "Shared passages", text: "Where one book quotes another at length: Isaiah in Nephi, Malachi in 3 Nephi, the Gospels side by side." },
  { to: "/insights/timeline", icon: "⏳", title: "Book of Mormon timeline", text: "Every verse that tells the year, on one line from Lehi leaving Jerusalem to Moroni's farewell." },
  { to: "/insights/deity", icon: "✨", title: "Names for Deity", text: "Lord, Jehovah, Redeemer, Lamb, Holy One of Israel: how each book speaks of God." },
  { to: "/insights/questions", icon: "❓", title: "Every question asked", text: "All the questions in the scriptures, including the ones God asks." },
  { to: "/insights/chiasmus", icon: "🪞", title: "Mirrored passages", text: "Chiasmus candidates: wording that turns and mirrors itself, and a mirror map for any chapter." },
  { to: "/insights/themes", icon: "🧭", title: "Theme profiles", text: "Faith, covenant, war, joy, sorrow… compare the shape of any books on one web." },
  { to: "/insights/unique", icon: "💎", title: "Words of one book", text: "The words each book alone uses: each writer's own vocabulary." },
];

export default function InsightsHub() {
  const { user, available } = useAuth();
  return (
    <>
      <h1 className="font-display text-3xl font-semibold">Insights</h1>
      <p className="mb-6 mt-1 text-stone-600 dark:text-stone-400">
        Patterns found by counting the words of the scriptures themselves. Every chart leads back to the verses, so you can read and weigh them for yourself.
      </p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {CARDS.map((c) => (
          <li key={c.to}>
            <Link
              to={c.to}
              className="group flex h-full gap-3 rounded-2xl border border-stone-200 bg-white/80 p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md dark:border-stone-800 dark:bg-stone-900/80 dark:hover:border-amber-700"
            >
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-xl dark:bg-amber-900/40">
                {c.icon}
              </span>
              <span>
                <span className="block font-display text-lg font-semibold group-hover:text-amber-800 dark:group-hover:text-amber-300">{c.title}</span>
                <span className="text-sm text-stone-600 dark:text-stone-400">{c.text}</span>
              </span>
            </Link>
          </li>
        ))}
        {available && (
          <li className="sm:col-span-2">
            <Link
              to="/insights/me"
              className="group flex gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm transition hover:border-amber-400 dark:border-amber-900/50 dark:bg-amber-950/30"
            >
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-200 text-xl dark:bg-amber-900/60">
                🗺️
              </span>
              <span>
                <span className="block font-display text-lg font-semibold">Your study map</span>
                <span className="text-sm text-stone-600 dark:text-stone-400">
                  {user ? "The chapters you've read and the words you've looked up, across all the scriptures." : "Sign in to keep a map of the chapters you've read and the words you've looked up."}
                </span>
              </span>
            </Link>
          </li>
        )}
      </ul>
    </>
  );
}

/** Small shared pieces for the insight pages. */
export function InsightHeader({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <nav className="mb-4 text-sm text-stone-500">
        <Link to="/insights" className="hover:underline">
          Insights
        </Link>{" "}
        › {title}
      </nav>
      <h1 className="font-display text-3xl font-semibold">{title}</h1>
      <div className="mb-5 mt-1 space-y-1 text-stone-600 dark:text-stone-400">{children}</div>
    </>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-lg border border-stone-200 p-0.5 text-sm dark:border-stone-800">
      {options.map(([v, text]) => (
        <button
          key={v}
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`rounded-md px-2.5 py-1 ${value === v ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900" : "text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export const VOLUME_NAMES: Record<string, string> = {
  ot: "Old Testament",
  nt: "New Testament",
  bofm: "Book of Mormon",
  dc: "Doctrine and Covenants",
  pgp: "Pearl of Great Price",
};

export function VolumeSwatch({ vol }: { vol: string }) {
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-sm" style={{ background: `var(--vol-${vol})` }} />;
}
