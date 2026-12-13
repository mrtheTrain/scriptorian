import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { loadMoney, type MoneyData, type MoneyTerm } from "../../lib/insights";
import { formatRef, loadVerseIndex, refPath, type VerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Segmented, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";
import VerseList from "../../components/VerseList";

const VOLS = ["ot", "nt", "bofm", "dc", "pgp"];
const PAGE = 20;
const link = "text-amber-700 hover:underline dark:text-amber-400";

const sumOf = (by: Record<string, number>) => VOLS.reduce((s, v) => s + (by[v] ?? 0), 0);

/** 0.5 → "½", 1.5 → "1½", 0.125 → "⅛". */
function amount(n: number) {
  const whole = Math.floor(n);
  const frac = n - whole;
  const f = frac === 0.5 ? "½" : frac === 0.25 ? "¼" : frac === 0.125 ? "⅛" : frac ? frac.toString() : "";
  return whole ? `${whole}${f}` : f || "0";
}

function VerseLink({ index, id }: { index: VerseIndex; id: number }) {
  const r = index.ref(id);
  return (
    <Link to={refPath(r)} className={link}>
      {formatRef(r)}
    </Link>
  );
}

function RangeLink({ index, range: [a, z] }: { index: VerseIndex; range: [number, number] }) {
  const r = index.ref(a);
  const end = index.ref(z);
  return (
    <Link to={refPath(r)} className={link}>
      {formatRef(r)}
      {z > a && `–${end.chapter === r.chapter ? end.verse : `${end.chapter}:${end.verse}`}`}
    </Link>
  );
}

/** Every verse a term is counted in. */
function TermVerses({ index, t, onClose }: { index: VerseIndex; t: MoneyTerm; onClose: () => void }) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(t.verses.length / PAGE);
  const here = useRef<HTMLElement>(null);
  useEffect(() => {
    here.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, []);
  return (
    <section ref={here} className="mt-4 scroll-mt-20 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">
          “{t.term}” ({t.verses.length} {t.verses.length === 1 ? "verse" : "verses"})
        </h2>
        <button onClick={onClose} className={`text-sm ${link}`}>
          Close
        </button>
      </div>
      <p className="mt-1 text-sm text-stone-500">
        Counted: {t.forms.join(", ")}.{t.sense && <> Only as {t.sense}.</>}{" "}
        {!t.term.includes(" ") && (
          <Link to={`/word/${encodeURIComponent(t.term)}`} className={link}>
            Every use of “{t.term}”
          </Link>
        )}
      </p>
      <VerseList index={index} ids={t.verses.slice(page * PAGE, page * PAGE + PAGE)} highlight={() => t.forms} />
      {pages > 1 && (
        <div className="mt-2 flex items-center gap-3 text-sm">
          <button disabled={page === 0} onClick={() => setPage(page - 1)} className={`${link} disabled:opacity-40`}>
            ← Previous
          </button>
          <span className="text-stone-500">
            {page + 1} of {pages}
          </span>
          <button disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className={`${link} disabled:opacity-40`}>
            Next →
          </button>
        </div>
      )}
    </section>
  );
}

function TermChart({ d, terms, measure, onPick }: { d: MoneyData; terms: MoneyTerm[]; measure: "count" | "rate"; onPick: (t: string) => void }) {
  const value = (by: Record<string, number>, v: string) => (measure === "count" ? (by[v] ?? 0) : (100000 * (by[v] ?? 0)) / d.volWords[v]);
  const total = (by: Record<string, number>) => VOLS.reduce((s, v) => s + value(by, v), 0);
  const sorted = [...terms].sort((a, b) => total(b.byVol) - total(a.byVol));
  const max = Math.max(1, ...sorted.map((t) => total(t.byVol)));
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
      <ul className="space-y-0.5">
        {sorted.map((t) => (
          <li key={t.term} className="grid grid-cols-[7rem_1fr_3.5rem] items-center gap-2 text-sm sm:grid-cols-[9rem_1fr_4rem]">
            <button
              onClick={() => onPick(t.term)}
              title={t.sense ? `Counted as ${t.sense}` : `Every verse with “${t.term}”`}
              aria-label={t.sense ? `${t.term}, counted as ${t.sense}` : `${t.term}: show the verses`}
              className="truncate text-left font-medium hover:underline"
            >
              {t.term}
              {t.sense && (
                <span aria-hidden className="text-amber-700 dark:text-amber-400">
                  *
                </span>
              )}
            </button>
            <span className="flex h-3 gap-[2px]" style={{ width: `${Math.max(2, (100 * total(t.byVol)) / max)}%` }} title={VOLS.filter((v) => t.byVol[v]).map((v) => `${VOLUME_NAMES[v]}: ${t.byVol[v]}`).join(" · ")}>
              {VOLS.filter((v) => value(t.byVol, v) > 0).map((v, k, arr) => (
                <span key={v} className={k === arr.length - 1 ? "rounded-r-[4px]" : ""} style={{ flex: value(t.byVol, v), background: `var(--vol-${v})` }} />
              ))}
            </span>
            <span className="text-right text-xs tabular-nums text-stone-500">{measure === "count" ? total(t.byVol).toLocaleString() : total(t.byVol).toFixed(1)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-stone-500">
        {VOLS.map((v) => (
          <span key={v} className="flex items-center gap-1">
            <span className="inline-block size-2.5 rounded-sm" style={{ background: `var(--vol-${v})` }} /> {VOLUME_NAMES[v]}
          </span>
        ))}
      </div>
    </div>
  );
}

function Result({ e }: { e: MoneyData["equivalences"][number] }) {
  const r = e.result;
  if (!r) return null;
  if (r.perTalent)
    return (
      <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm tabular-nums dark:bg-amber-950/40">
        {r.men!.toLocaleString()} men × ½ shekel = {r.totalShekels!.toLocaleString()} shekels, reported as {r.talents} talents and {r.shekelsOver!.toLocaleString()} shekels. So ({r.totalShekels!.toLocaleString()} − {r.shekelsOver!.toLocaleString()}) ÷ {r.talents} ={" "}
        <strong>{r.perTalent.toLocaleString()} shekels to a talent</strong>, if the text's figures are taken together.
      </p>
    );
  if (r.parts)
    return (
      <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm tabular-nums dark:bg-amber-950/40">
        {r.parts.join(" + ")} = <strong>{r.total} {r.unit}</strong>
      </p>
    );
  return null;
}

export default function MoneyPage() {
  const data = useAsync(loadMoney, []);
  const index = useAsync(loadVerseIndex, []);
  const [params, setParams] = useSearchParams();
  const [measure, setMeasure] = useState<"count" | "rate">("count");

  if (data.loading || index.loading) return <Loading />;
  if (data.error || !data.data || !index.data) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const d = data.data;
  const ix = index.data;
  const groupParam = params.get("group") ?? "all";
  const group = groupParam === "all" || d.categories.some((c) => c.id === groupParam) ? groupParam : "all";
  const cats = group === "all" ? d.categories : d.categories.filter((c) => c.id === group);
  const terms = cats.flatMap((c) => c.terms);
  const all = d.categories.flatMap((c) => c.terms);
  const picked = all.find((t) => t.term === params.get("term"));
  const set = (k: string, v: string | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v === null) n.delete(k);
        else n.set(k, v);
        return n;
      },
      { replace: true },
    );
  const unknownTerm = params.get("term") && !picked;
  const subtitle = group === "all" ? "Every term" : cats[0].label;

  return (
    <>
      <InsightHeader title="Money in scripture">
        <p>
          Shekels and talents, pennies and mites, and the senines and onties of the Nephites: the words for money in every volume, counted from the text. Below them, what the verses themselves say one measure is worth in another, and the stories to read.
        </p>
      </InsightHeader>
      {unknownTerm && <p className="mb-3 text-sm text-stone-500">There's no money term “{params.get("term")}” here. Choose one from the chart.</p>}
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented label="Group" value={group} onChange={(v) => set("group", v === "all" ? null : v)} options={[["all", "All"], ...d.categories.map((c): [string, string] => [c.id, c.label])]} />
        <Segmented
          label="Measure"
          value={measure}
          onChange={setMeasure}
          options={[
            ["count", "Uses"],
            ["rate", "Per 100,000 words of each volume"],
          ]}
        />
      </div>
      <Exportable
        title="Money in scripture"
        subtitle={subtitle}
        note="Uses of each money word, split by volume. Words with other meanings (talent, pound, shiblon, leah…) are counted only as money."
        csv={() => ({
          header: ["Group", "Term", "Forms counted", "Counted only as", "Total uses", ...VOLS.map((v) => VOLUME_NAMES[v]), "Verses"],
          rows: d.categories.flatMap((c) =>
            c.terms.map((t) => [c.label, t.term, t.forms.join(" / "), t.sense ?? "", sumOf(t.byVol), ...VOLS.map((v) => t.byVol[v] ?? 0), t.verses.map((id) => formatRef(ix.ref(id))).join("; ")]),
          ),
        })}
        more={[
          {
            label: "Alma 11 spreadsheet",
            title: "The Nephite measures of Alma 11",
            csv: () => ({
              header: ["Measure", "Metal", "As the text gives it", "In senines", "Verse"],
              rows: d.alma11.map((u) => [u.unit, u.metal ?? "", u.says, u.senines, formatRef(ix.ref(u.verse))]),
            }),
          },
        ]}
      >
        <TermChart d={d} terms={terms} measure={measure} onPick={(t) => set("term", t)} />
      </Exportable>
      {picked && <TermVerses key={picked.term} index={ix} t={picked} onClose={() => set("term", null)} />}
      <p className="mt-3 text-xs text-stone-500">
        Select a term for every verse it's counted in. * Counted in one sense only:{" "}
        {all
          .filter((t) => t.sense)
          .map((t) => `${t.term} (${t.sense})`)
          .join("; ")}
        . Many Old Testament measures are weights, not coins: silver and gold were weighed out.
      </p>

      <section className="mt-8">
        <h2 className="font-display text-2xl font-semibold">What the text says they're worth</h2>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
          Only what the verses themselves state, with the arithmetic on their own numbers. No modern prices or weights: those depend on outside sources this page doesn't use.
        </p>
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {d.equivalences.map((e) => (
            <li key={e.id} className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
              <h3 className="font-display text-lg font-semibold">{e.title}</h3>
              <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{e.says}</p>
              <Result e={e} />
              <p className="mt-2 flex flex-wrap gap-x-3 text-sm">
                {e.verses.map((id) => (
                  <VerseLink key={id} index={ix} id={id} />
                ))}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="font-display text-2xl font-semibold">The Nephite measures, Alma 11</h2>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
          The Nephites “did not reckon after the manner of the Jews” (Alma 11:4). Each measure as the chapter gives it, counted in senines; a senum of silver “was equal to a senine of gold” (11:7). Where the text says “the value of them all”, this reads it as their sum: weigh that reading
          for yourself.
        </p>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-wide text-stone-500 dark:border-stone-800">
                <th className="px-3 py-2">Measure</th>
                <th className="px-3 py-2">Metal</th>
                <th className="px-3 py-2">As the text gives it</th>
                <th className="px-3 py-2 text-right">Senines</th>
                <th className="w-1/4 px-3 py-2">
                  <span className="sr-only">Bar</span>
                </th>
                <th className="px-3 py-2">Verse</th>
              </tr>
            </thead>
            <tbody>
              {d.alma11.map((u) => (
                <tr key={u.unit} className="border-b border-stone-100 last:border-0 dark:border-stone-800/60">
                  <td className="px-3 py-1.5 font-medium">{u.unit}</td>
                  <td className="px-3 py-1.5 text-stone-500">{u.metal ?? "—"}</td>
                  <td className="px-3 py-1.5">
                    {u.says}
                    {u.reading && <span className="text-amber-700 dark:text-amber-400"> †</span>}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{amount(u.senines)}</td>
                  <td className="px-3 py-1.5">
                    <span
                      aria-hidden
                      className={`block h-2.5 rounded-r-[4px] ${u.metal === "silver" ? "bg-stone-400 dark:bg-stone-500" : u.metal === "gold" ? "bg-amber-500 dark:bg-amber-600" : "border border-stone-400 dark:border-stone-500"} ${u.reading ? "opacity-60" : ""}`}
                      style={{ width: `${(100 * u.senines) / 7}%`, backgroundImage: u.metal === "silver" ? "repeating-linear-gradient(135deg, transparent 0 3px, rgb(255 255 255 / 0.35) 3px 5px)" : undefined }}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5">
                    <VerseLink index={ix} id={u.verse} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-stone-500">Gold bars are solid, silver bars striped; outlined where the text names no metal. † A reading of “the value of them all”, not the text's own number.</p>
      </section>

      <section className="mt-8">
        <h2 className="font-display text-2xl font-semibold">Find the story</h2>
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {d.stories.map((s) => (
            <li key={s.title} className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
              <h3 className="font-display text-lg font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{s.text}</p>
              <p className="mt-2 flex flex-wrap gap-x-3 text-sm">
                {s.passages.map((p) => (
                  <RangeLink key={p[0]} index={ix} range={p} />
                ))}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-6 text-xs text-stone-500">
        Webster's 1828 dictionary, a tap away on any word, defines these from the scholarship of its day; where it and the verses differ, the verses are the measure.
      </p>
      <Connections
        links={[
          { to: "/insights/numbers", label: "Numbers in scripture" },
          { to: "/insights/web?w=money,silver,gold,talents,penny", label: "Money as a word web" },
          { to: "/insights/people?vol=bofm&name=Zeezrom", label: "Zeezrom among the people of Alma" },
          { to: "/insights/nature", label: "Metals and stones" },
        ]}
      />
    </>
  );
}
