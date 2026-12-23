import type { ReactNode } from "react";
import { Link } from "react-router";
import { ISSUES_URL, SCRIPTURE_SOURCE_URL } from "../components/Footer";
import { DAILY_LIMIT } from "../lib/askAccount";
import { PageTitle } from "../ui";

const UPDATED = "December 23, 2026";
const REPO_URL = "https://github.com/mrtheTrain/scriptorian";

function Page({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <article className="max-w-2xl">
      <PageTitle>{title}</PageTitle>
      <h1 className="font-display text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-stone-600 sm:text-lg dark:text-stone-400">{intro}</p>
      <div className="mt-6 space-y-6 leading-relaxed [&_a]:font-medium [&_a]:text-amber-800 [&_a]:underline-offset-2 hover:[&_a]:underline dark:[&_a]:text-amber-300 [&_h2]:mb-2 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
    </article>
  );
}

const contact = (
  <a href={ISSUES_URL} target="_blank" rel="noreferrer">
    Report a problem
  </a>
);

export function AboutPage() {
  return (
    <Page title="About Scriptorian" intro="A quiet place to read the Standard Works and look more closely at their words.">
      <section>
        <h2>What it is</h2>
        <p>
          Scriptorian sets the Old and New Testaments, the Book of Mormon, the Doctrine and Covenants and the Pearl of Great Price side by side, with tools for
          slower, deeper study: the 1828 meaning of any word you tap, related verses, word clouds for every book and chapter, and patterns traced across all
          five volumes, from the people and places to the money, the questions and the shared passages.
        </p>
      </section>
      <section>
        <h2>How it's made</h2>
        <ul>
          <li>Counts, word clouds, related verses and insights are worked out by computer from the text itself. They are patterns to weigh, not conclusions.</li>
          <li>Book and chapter summaries are drafted with AI help and then read against the verses by hand. They are labeled wherever they appear.</li>
          <li>
            The study companion ("Ask", for signed-in readers) answers only from the verses, definitions, Hebrew and Greek words and names Scriptorian gives it,
            and links what it rests on, so you can read it yourself.
          </li>
          <li>
            Definitions are Noah Webster's 1828 dictionary and, for Bible names, M. G. Easton's 1893 Bible dictionary, quoted as printed from scans. Some
            scanning errors remain.
          </li>
        </ul>
      </section>
      <section>
        <h2>Where the words come from</h2>
        <p>
          The scripture text is the King James Version of the Bible and the Book of Mormon, Doctrine and Covenants and Pearl of Great Price, from the open{" "}
          <a href={SCRIPTURE_SOURCE_URL} target="_blank" rel="noreferrer">
            scriptures-json
          </a>{" "}
          collection. Scriptorian never changes or paraphrases it.
        </p>
      </section>
      <section>
        <h2>Who makes it</h2>
        <p>
          Scriptorian is an independent project, not made, sponsored or endorsed by The Church of Jesus Christ of Latter-day Saints. It is free, carries no
          ads and no trackers, and its code is{" "}
          <a href={REPO_URL} target="_blank" rel="noreferrer">
            open source
          </a>
          . Found a mistake or have an idea? {contact}.
        </p>
      </section>
      <p className="text-sm text-stone-500">
        See also <Link to="/privacy">Privacy</Link> and <Link to="/terms">Terms</Link>.
      </p>
    </Page>
  );
}

export function PrivacyPage() {
  return (
    <Page title="Privacy" intro={`What Scriptorian keeps, where, and how to remove it. Last updated ${UPDATED}.`}>
      <section>
        <h2>Reading without signing in</h2>
        <ul>
          <li>Nothing about you is sent anywhere. There are no ads, analytics or third-party trackers.</li>
          <li>
            Your reading settings, the chapter you were last reading, your word cloud design, a connection you've begun to gather, the passages and words you're learning in Play and which tips you've seen are kept in this browser only. Clearing
            your browser's site data removes them.
          </li>
          <li>The site is hosted on Google's Firebase Hosting, which, like any web host, handles your IP address to deliver the pages.</li>
        </ul>
      </section>
      <section>
        <h2>If you sign in</h2>
        <p>Sign-in uses your Google account through Firebase Authentication. What's kept in your account, readable only by you:</p>
        <ul>
          <li>
            Your notes, highlights and connections. Change or delete them in <Link to="/notebook">Your notebook</Link>. They are never sent to the study
            companion.
          </li>
          <li>Your study plans and which days you've finished.</li>
          <li>
            The passages and words you're learning in <Link to="/play">Play</Link>, and when each comes back. What you learned in this browser before signing in moves to your account.
          </li>
          <li>
            The chapters you open and the words you look up, for your study map. Pause or clear it in <Link to="/settings">Settings</Link>.
          </li>
          <li>Your study companion settings and how many questions you've asked today (the daily limit is {DAILY_LIMIT}).</li>
          <li>
            Your questions and their answers, unless you turn that off in Settings. Delete any or all of them in <Link to="/my-questions">Your questions</Link>.
          </li>
        </ul>
        <p className="mt-3">
          While you're signed in, this browser keeps its own copy of these so they open without a connection. Signing out removes it, so sign out when you
          finish on a shared computer.
        </p>
      </section>
      <section>
        <h2>The study companion</h2>
        <p>
          When you ask a question, it is sent to Google's Gemini through Firebase AI Logic, along with the verses, definitions and names it draws on and, for a
          follow-up, the last few questions and answers of the same conversation. Your notes, highlights and connections are never sent. This runs on Google's free tier,
          where Google may use questions to improve its products, so please don't include personal details. Google's reCAPTCHA (App Check) loads when you first
          ask, to keep the service from being abused.
        </p>
      </section>
      <section>
        <h2>Removing everything</h2>
        <p>
          In <Link to="/settings">Settings</Link>, "Delete my account" removes your notes, highlights and connections, your study plans and study map, what you're learning in Play,
          your saved questions and answers, your settings and your sign-in account, all at once. You can also delete any of them on their own. Questions already sent to the study companion
          can't be called back from Google.
        </p>
      </section>
    </Page>
  );
}

export function TermsPage() {
  return (
    <Page title="Terms of use" intro={`Plain terms for a free study tool. Last updated ${UPDATED}.`}>
      <section>
        <h2>Using Scriptorian</h2>
        <ul>
          <li>Scriptorian is free for personal study, teaching and sharing.</li>
          <li>Please use the study companion fairly: it has a daily limit, and features may be paused or changed when needed.</li>
        </ul>
      </section>
      <section>
        <h2>What to trust, and how much</h2>
        <ul>
          <li>The scripture text is shown as it comes from its source. Always let the verses themselves have the final word.</li>
          <li>
            Counts, patterns, summaries and companion answers are made by computer or with AI help and can be wrong or incomplete. Check them against the verses
            they cite.
          </li>
          <li>The 1828 and 1893 dictionaries are read from scans and may contain errors. Their views are their authors', from their own day.</li>
          <li>
            Scriptorian is not an official resource of The Church of Jesus Christ of Latter-day Saints and does not speak for it on doctrine or anything else.
          </li>
        </ul>
      </section>
      <section>
        <h2>Sharing what you make</h2>
        <p>
          The scripture text and the old dictionaries are in the public domain. Images and spreadsheets you download from Scriptorian are yours to share. The
          app's code is open source under the MIT license.
        </p>
      </section>
      <section>
        <h2>No warranty</h2>
        <p>
          Scriptorian is offered as is, without warranty of any kind, and may change or go offline at any time. Questions? {contact}.
        </p>
      </section>
    </Page>
  );
}
