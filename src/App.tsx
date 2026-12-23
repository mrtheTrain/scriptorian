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
import { lazy, Suspense, useEffect } from "react";
import { Search } from "lucide-react";
import { Loading } from "./ui";
import TabBar from "./components/TabBar";
import { exploreTarget, inReader, readTarget, useScrollMemory } from "./lib/nav";
import { getLastRead } from "./lib/daily";
import Footer from "./components/Footer";
import { AnswerPill } from "./components/ask/AskLink";
import { ConnectPill } from "./components/notebook/Gathering";
import { useChromeHidden } from "./lib/chrome";

// Insights pages load on demand, so the reader stays light.
const PlansPage = lazy(() => import("./pages/PlansPage"));
const PlayPage = lazy(() => import("./pages/play/PlayPage"));
const MemorizePage = lazy(() => import("./pages/play/MemorizePage"));
const PracticePage = lazy(() => import("./pages/play/PracticePage"));
const DivePage = lazy(() => import("./pages/play/DivePage"));
const RootPage = lazy(() => import("./pages/RootPage"));
const SearchPage = lazy(() => import("./pages/SearchPage"));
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
const HymnScripturePage = lazy(() => import("./pages/insights/HymnScripturePage"));
const HymnWordsPage = lazy(() => import("./pages/insights/HymnWordsPage"));
const NamePage = lazy(() => import("./pages/NamePage"));
const HymnsPage = lazy(() => import("./pages/HymnsPage"));
const notebookPage = () => import("./pages/NotebookPage");
const NotebookPage = lazy(notebookPage);
const ConnectPage = lazy(() => notebookPage().then((m) => ({ default: m.ConnectPage })));
const AskPage = lazy(() => import("./pages/AskPage"));
const AskHistoryPage = lazy(() => import("./pages/AskHistoryPage"));
const AboutPage = lazy(() => import("./pages/AboutPages").then((m) => ({ default: m.AboutPage })));
const PrivacyPage = lazy(() => import("./pages/AboutPages").then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import("./pages/AboutPages").then((m) => ({ default: m.TermsPage })));

const navLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors sm:px-3 ${
    isActive ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100" : "text-stone-700 hover:bg-stone-200/70 dark:text-stone-300 dark:hover:bg-stone-800"
  }`;

export default function App() {
  const { pathname, search, state } = useLocation();
  const hidden = useChromeHidden();
  const read = readTarget(pathname, getLastRead());
  const { user } = useAuth();
  useScrollMemory();
  // A signed-in reader's notebook should open offline too: fetch its page while there is a connection.
  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => void notebookPage().catch(() => {}), 4000);
    return () => clearTimeout(t);
  }, [user]);
  // The chapter page shows its own, which opens beside the text.
  const inChapter = inReader(pathname) && pathname.split("/").filter(Boolean).length > 2;
  return (
    <div className="min-h-dvh">
      <header
        className={`sticky top-0 z-20 border-b border-stone-200/80 bg-stone-50/85 pt-[env(safe-area-inset-top)] backdrop-blur-md transition-transform duration-300 dark:border-stone-800 dark:bg-stone-950/85 ${
          hidden ? "max-md:-translate-y-full" : ""
        }`}
      >
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-2 md:py-2.5">
          <Link to="/" className="flex items-center gap-2">
            <img src="/favicon.svg" alt="" className="size-7 md:size-8" />
            <span className="font-display text-lg font-semibold tracking-tight md:text-xl">{APP_NAME}</span>
          </Link>
          <Link to="/search" aria-label="Search by meaning" title="Search by meaning" className="grid size-10 place-items-center rounded-full hover:bg-stone-200/60 md:hidden dark:hover:bg-stone-800">
            <Search aria-hidden className="size-5 text-amber-700 dark:text-amber-400" />
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1 max-md:hidden">
            <NavLink to={read.to} className={() => navLink({ isActive: read.active })} title={read.to === "/" ? "The Standard Works" : "Continue reading"}>
              Read
            </NavLink>
            <NavLink to={exploreTarget(pathname, search)} className={() => navLink({ isActive: pathname.startsWith("/explore") || pathname.startsWith("/word") })}>
              Explore
            </NavLink>
            <NavLink to="/search" className={navLink}>
              Search
            </NavLink>
            <NavLink to="/insights" className={navLink}>
              Insights
            </NavLink>
            <NavLink to="/hymns" className={navLink}>
              Hymns
            </NavLink>
            <NavLink to="/dictionary" className={navLink}>
              1828 Dictionary
            </NavLink>
            <AccountButton />
          </nav>
        </div>
      </header>
      <main className="page mx-auto max-w-3xl px-4 pt-5 pb-12 md:pt-6">
        <ErrorBoundary key={pathname}>
        <div className="page-in">
        <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/explore/:volume" element={<ExplorePage />} />
          <Route path="/explore/:volume/:book" element={<ExplorePage />} />
          <Route path="/explore/:volume/:book/:chapter" element={<ExplorePage />} />
          <Route path="/word/:word" element={<WordPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/root/:strong" element={<RootPage />} />
          <Route path="/plans" element={<PlansPage />} />
          <Route path="/play" element={<PlayPage />} />
          <Route path="/play/memorize" element={<MemorizePage />} />
          <Route path="/play/memorize/:ref" element={<PracticePage />} />
          <Route path="/play/dive" element={<DivePage />} />
          <Route path="/dictionary" element={<DictionaryPage />} />
          <Route path="/dictionary/:word" element={<DictionaryPage />} />
          <Route path="/names" element={<NamePage />} />
          <Route path="/names/:name" element={<NamePage />} />
          <Route path="/hymns" element={<HymnsPage />} />
          <Route path="/hymns/:id" element={<HymnsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/ask" element={<AskPage />} />
          <Route path="/my-questions" element={<AskHistoryPage />} />
          <Route path="/notebook" element={<NotebookPage />} />
          <Route path="/notebook/connect" element={<ConnectPage />} />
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
          <Route path="/insights/hymns" element={<HymnScripturePage />} />
          <Route path="/insights/hymn-words" element={<HymnWordsPage />} />
          <Route path="/:volume/:book" element={<BookPage />} />
          <Route path="/:volume/:book/:chapter" element={<ChapterPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        </div>
        </ErrorBoundary>
      </main>
      <Footer />
      {!inChapter && pathname !== "/notebook/connect" && (state?.from === "ask" ? <AnswerPill /> : pathname !== "/ask" && <ConnectPill />)}
      <TabBar />
    </div>
  );
}

function AccountButton() {
  const { available, ready, user, signIn } = useAuth();
  if (!available || !ready) return null;
  const button = "rounded-full px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap text-stone-700 hover:bg-stone-200/70 sm:px-3 dark:text-stone-300 dark:hover:bg-stone-800";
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
