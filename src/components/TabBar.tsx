import { Link, useLocation } from "react-router";
import { BookA, BookOpen, Compass, Lightbulb, UserRound, type LucideIcon } from "lucide-react";
import { useAuth } from "../lib/auth";
import { getLastRead } from "../lib/daily";
import { exploreTarget, inReader } from "../lib/nav";
import { useChromeHidden } from "../lib/chrome";

type Tab = { to: string; label: string; icon: LucideIcon; active: boolean };

/**
 * The phone's main navigation, within reach of a thumb. Read opens the chapter you were last
 * reading; tapping it again while reading goes back to the library (like any tab returning to its
 * start). Wide screens use the links in the header instead.
 */
export default function TabBar() {
  const { pathname, search } = useLocation();
  const { available } = useAuth();
  const hidden = useChromeHidden();
  const last = getLastRead();
  const reading = pathname === "/" || inReader(pathname);
  const tabs: Tab[] = [
    { to: reading || !last ? "/" : `/${last.volume}/${last.book}/${last.chapter}`, label: "Read", icon: BookOpen, active: reading },
    { to: exploreTarget(pathname, search), label: "Explore", icon: Compass, active: pathname.startsWith("/explore") || pathname.startsWith("/word") },
    { to: "/insights", label: "Insights", icon: Lightbulb, active: pathname.startsWith("/insights") || pathname.startsWith("/names") },
    { to: "/dictionary", label: "Dictionary", icon: BookA, active: pathname.startsWith("/dictionary") },
  ];
  if (available) tabs.push({ to: "/settings", label: "Me", icon: UserRound, active: pathname === "/settings" || pathname === "/my-questions" });

  return (
    <nav
      aria-label="Main"
      className={`fixed inset-x-0 bottom-0 z-20 border-t border-stone-200/80 bg-stone-50/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md transition-transform duration-300 md:hidden dark:border-stone-800 dark:bg-stone-950/90 ${
        hidden ? "translate-y-full" : ""
      }`}
    >
      <ul className="mx-auto flex max-w-md">
        {tabs.map(({ to, label, icon: Icon, active }) => (
          <li key={label} className="flex-1">
            <Link
              to={to}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[0.7rem] font-semibold ${active ? "text-amber-800 dark:text-amber-300" : "text-stone-500 dark:text-stone-400"}`}
            >
              <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${active ? "bg-amber-100 dark:bg-amber-900/50" : ""}`}>
                <Icon aria-hidden className="size-5" strokeWidth={active ? 2.25 : 1.75} />
              </span>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
