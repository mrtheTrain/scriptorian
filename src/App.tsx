import { Link, Route, Routes } from "react-router";
import { APP_NAME } from "./lib/brand";
import { useAuth } from "./lib/auth";
import Home from "./pages/Home";
import BookPage from "./pages/BookPage";
import ChapterPage from "./pages/ChapterPage";
import NotFound from "./pages/NotFound";
import DictionaryPage from "./pages/DictionaryPage";
import ExplorePage from "./pages/ExplorePage";
import WordPage from "./pages/WordPage";

export default function App() {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-stone-50/90 backdrop-blur dark:border-stone-800 dark:bg-stone-950/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <img src="/favicon.svg" alt="" className="size-7" />
            <span className="max-sm:sr-only">{APP_NAME}</span>
          </Link>
          <nav className="flex items-center gap-1">
            <Link to="/explore" className="rounded-md px-2 py-1.5 text-sm font-medium hover:bg-stone-200 sm:px-3 dark:hover:bg-stone-800">
              Explore
            </Link>
            <Link to="/dictionary" className="rounded-md px-2 py-1.5 text-sm font-medium whitespace-nowrap hover:bg-stone-200 sm:px-3 dark:hover:bg-stone-800">
              <span className="max-sm:hidden">1828 </span>Dictionary
            </Link>
            <AccountButton />
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/explore/:volume" element={<ExplorePage />} />
          <Route path="/explore/:volume/:book" element={<ExplorePage />} />
          <Route path="/explore/:volume/:book/:chapter" element={<ExplorePage />} />
          <Route path="/word/:word" element={<WordPage />} />
          <Route path="/dictionary" element={<DictionaryPage />} />
          <Route path="/dictionary/:word" element={<DictionaryPage />} />
          <Route path="/:volume/:book" element={<BookPage />} />
          <Route path="/:volume/:book/:chapter" element={<ChapterPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  );
}

function AccountButton() {
  const { available, ready, user, signIn, signOut } = useAuth();
  if (!available || !ready) return null;
  const button = "rounded-md px-2 py-1.5 text-sm font-medium whitespace-nowrap hover:bg-stone-200 sm:px-3 dark:hover:bg-stone-800";
  return user ? (
    <button className={button} onClick={signOut} title={user.email ?? undefined}>
      Sign out
    </button>
  ) : (
    <button className={button} onClick={signIn}>
      Sign in
    </button>
  );
}
