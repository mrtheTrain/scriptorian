import { Link } from "react-router";
import { SOURCE as WEBSTER } from "../lib/dictionary";
import { EASTON } from "../lib/easton";

export const ISSUES_URL = "https://github.com/mrtheTrain/scriptorian/issues";
export const SCRIPTURE_SOURCE_URL = "https://github.com/bcbooks/scriptures-json";

const link = "underline decoration-stone-300 underline-offset-2 hover:text-stone-900 dark:decoration-stone-600 dark:hover:text-stone-100";

/** Where the words come from, who made this, and which version it is: at the end of every page. */
export default function Footer() {
  return (
    <footer className="mx-auto max-w-3xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] text-xs leading-relaxed text-stone-600 md:pb-10 dark:text-stone-400">
      <div className="space-y-3 border-t border-stone-200 pt-6 dark:border-stone-800">
        <nav aria-label="About Scriptorian" className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-stone-700 dark:text-stone-300">
          <Link to="/about" className="hover:underline">
            About
          </Link>
          <Link to="/privacy" className="hover:underline">
            Privacy
          </Link>
          <Link to="/terms" className="hover:underline">
            Terms
          </Link>
          <a href={ISSUES_URL} target="_blank" rel="noreferrer" className="hover:underline">
            Report a problem
          </a>
        </nav>
        <p>
          Scripture text: King James Version (Bible) and the Book of Mormon, Doctrine and Covenants and Pearl of Great Price, from the open{" "}
          <a href={SCRIPTURE_SOURCE_URL} target="_blank" rel="noreferrer" className={link}>
            scriptures-json
          </a>{" "}
          collection (bcbooks).
        </p>
        <p>
          Dictionary: {WEBSTER.author}, <cite>{WEBSTER.title}</cite> ({WEBSTER.year}), from the{" "}
          <a href={WEBSTER.scan} target="_blank" rel="noreferrer" className={link}>
            University of California's scan
          </a>
          . Bible names: {EASTON.author}, <cite>{EASTON.title}</cite> ({EASTON.year}), from the{" "}
          <a href={EASTON.scan} target="_blank" rel="noreferrer" className={link}>
            Library of Congress scan
          </a>
          . Both public domain.
        </p>
        <p>
          Scriptorian is an independent study tool. It is not made, sponsored or endorsed by The Church of Jesus Christ of Latter-day Saints.
        </p>
        <p className="text-stone-500">
          Version {__BUILD__.date} · {__BUILD__.commit}
        </p>
      </div>
    </footer>
  );
}
