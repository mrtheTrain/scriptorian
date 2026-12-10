import { Link, NavLink, Route, Routes, useLocation } from "react-router";
import { APP_NAME } from "./lib/brand";
import { useAuth } from "./lib/auth";
import Home from "./pages/Home";
import BookPage from "./pages/BookPage";
import ChapterPage from "./pages/ChapterPage";
import NotFound from "./pages/NotFound";
import DictionaryPage from "./pages/DictionaryPage";
import ExplorePage from "./pages/ExplorePage";
import WordPage from "./pages/WordPage";
import SettingsPage from "./pages/SettingsPage";
import ErrorBoundary from "./components/ErrorBoundary";
import { lazy, Suspense } from "react";
import { Loading } from "./ui";

// Insights pages load on demand, so the reader stays light.
const InsightsHub = lazy(() => import("./pages/insights/InsightsHub"));
const WordWebPage = lazy(() => import("./pages/insights/WordWebPage"));
const PeoplePage = lazy(() => import("./pages/insights/PeoplePage"));
const QuotationsPage = lazy(() => import("./pages/insights/QuotationsPage"));
const TimelinePage = lazy(() => import("./pages/insights/TimelinePage"));
const DeityPage = lazy(() => import("./pages/insights/DeityPage"));
const QuestionsPage = lazy(() => import("./pages/insights/QuestionsPage"));
const ChiasmusPage = lazy(() => import("./pages/insights/ChiasmusPage"));
const ThemesPage = lazy(() => import("./pages/insights/ThemesPage"));
const UniquePage = lazy(() => import("./pages/insights/UniquePage"));
const StudyMapPage = lazy(() => import("./pages/insights/StudyMapPage"));
const ComparePage = lazy(() => import("./pages/insights/ComparePage"));
const FingerprintsPage = lazy(() => import("./pages/insights/FingerprintsPage"));
const NumbersPage = lazy(() => import("./pages/insights/NumbersPage"));
const NaturePage = lazy(() => import("./pages/insights/NaturePage"));
const MoneyPage = lazy(() => import("./pages/insights/MoneyPage"));
const NarratorsPage = lazy(() => import("./pages/insights/NarratorsPage"));
const CommandmentsPage = lazy(() => import("./pages/insights/CommandmentsPage"));
const FormulasPage = lazy(() => import("./pages/insights/FormulasPage"));
const PhrasesPage = lazy(() => import("./pages/insights/PhrasesPage"));
const ThemeTrailPage = lazy(() => import("./pages/insights/ThemeTrailPage"));
const NewWordsPage = lazy(() => import("./pages/insights/NewWordsPage"));
const ConversationsPage = lazy(() => import("./pages/insights/ConversationsPage"));
const NamePage = lazy(() => import("./pages/NamePage"));
const AskHistoryPage = lazy(() => import("./pages/AskHistoryPage"));

const VOLUMES = new Set(["ot", "nt", "bofm", "dc", "pgp"]);

/**
 * Where "Explore" should take you from here: the chapter, book or volume you are reading
 * (or the scope a word page is filtered to), so exploring starts from where you are.
 */
function exploreTarget(pathname: string, search: string): string {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "explore") return pathname; // already exploring: stay
  if (VOLUMES.has(parts[0])) return `/explore/${parts.slice(0, 3).join("/")}`;
  if (parts[0] === "word") {
    const scope = new URLSearchParams(search).get("in");
    if (scope && /^[a-z0-9-]+(\/[a-z0-9-]+)?$/.test(scope)) return `/explore/${scope}`;
  }
  return "/explore";
}

const navLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors sm:px-3.5 ${
    isActive ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100" : "text-stone-700 hover:bg-stone-200/70 dark:text-stone-300 dark:hover:bg-stone-800"
  }`;

export default function App() {
  const { pathname, search } = useLocation();
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-stone-200/80 bg-stone-50/85 backdrop-blur-md dark:border-stone-800 dark:bg-stone-950/85">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-2.5">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/favicon.svg" alt="" className="size-8" />
            <span className="font-display text-xl font-semibold tracking-tight max-sm:sr-only">{APP_NAME}</span>
          </Link>
          <nav className="flex items-center gap-0.5 sm:gap-1">
            <NavLink to={exploreTarget(pathname, search)} className={() => navLink({ isActive: pathname.startsWith("/explore") || pathname.startsWith("/word") })}>
              Explore
            </NavLink>
            <NavLink to="/insights" className={navLink}>
              Insights
            </NavLink>
            <NavLink to="/dictionary" className={navLink}>
              <span className="max-sm:hidden">1828 </span>Dictionary
            </NavLink>
            <AccountButton />
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">
        <ErrorBoundary key={pathname}>
        <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/explore/:volume" element={<ExplorePage />} />
          <Route path="/explore/:volume/:book" element={<ExplorePage />} />
          <Route path="/explore/:volume/:book/:chapter" element={<ExplorePage />} />
          <Route path="/word/:word" element={<WordPage />} />
          <Route path="/dictionary" element={<DictionaryPage />} />
          <Route path="/dictionary/:word" element={<DictionaryPage />} />
          <Route path="/names" element={<NamePage />} />
          <Route path="/names/:name" element={<NamePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/my-questions" element={<AskHistoryPage />} />
          <Route path="/insights" element={<InsightsHub />} />
          <Route path="/insights/web" element={<WordWebPage />} />
          <Route path="/insights/people" element={<PeoplePage />} />
          <Route path="/insights/quotations" element={<QuotationsPage />} />
          <Route path="/insights/timeline" element={<TimelinePage />} />
          <Route path="/insights/deity" element={<DeityPage />} />
          <Route path="/insights/questions" element={<QuestionsPage />} />
          <Route path="/insights/chiasmus" element={<ChiasmusPage />} />
          <Route path="/insights/themes" element={<ThemesPage />} />
          <Route path="/insights/unique" element={<UniquePage />} />
          <Route path="/insights/me" element={<StudyMapPage />} />
          <Route path="/insights/compare" element={<ComparePage />} />
          <Route path="/insights/fingerprints" element={<FingerprintsPage />} />
          <Route path="/insights/numbers" element={<NumbersPage />} />
          <Route path="/insights/nature" element={<NaturePage />} />
          <Route path="/insights/money" element={<MoneyPage />} />
          <Route path="/insights/narrators" element={<NarratorsPage />} />
          <Route path="/insights/commandments" element={<CommandmentsPage />} />
          <Route path="/insights/formulas" element={<FormulasPage />} />
          <Route path="/insights/phrases" element={<PhrasesPage />} />
          <Route path="/insights/theme-trail" element={<ThemeTrailPage />} />
          <Route path="/insights/new-words" element={<NewWordsPage />} />
          <Route path="/insights/conversations" element={<ConversationsPage />} />
          <Route path="/:volume/:book" element={<BookPage />} />
          <Route path="/:volume/:book/:chapter" element={<ChapterPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}

function AccountButton() {
  const { available, ready, user, signIn } = useAuth();
  if (!available || !ready) return null;
  const button = "rounded-full px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap text-stone-700 hover:bg-stone-200/70 sm:px-3.5 dark:text-stone-300 dark:hover:bg-stone-800";
  return user ? (
    <NavLink to="/settings" className={navLink} title={user.email ?? undefined}>
      Settings
    </NavLink>
  ) : (
    <button className={button} onClick={signIn}>
      Sign in
    </button>
  );
}
