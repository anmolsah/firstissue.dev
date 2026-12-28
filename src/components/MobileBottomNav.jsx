import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { ThemeToggle } from "./Valley";
import { useNavigate, useLocation } from "react-router-dom";
import { Compass, Bookmark, User, TrendingUp, BookOpen } from "lucide-react";

/**
 * Global Mobile Bottom Navigation Bar
 * Shown on all dashboard pages for screens < lg (1024px).
 * Provides navigation between Explore, Bookmarks, Profile, Status, and Docs.
 */
const MobileBottomNav = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [expanded, setExpanded] = useState(false);
  const navItems = [
    { icon: Compass, label: "Explore", path: "/explore" },
    { icon: Bookmark, label: "Saved", path: "/bookmarks" },
    { icon: User, label: "Profile", path: "/profile" },
    { icon: TrendingUp, label: "Status", path: "/status" },
    { icon: BookOpen, label: "Docs", path: "/getting-started" },
  ];

  const isActive = (path) => {
    // Special case: docs pages can start with /docs or /getting-started
    if (path === "/getting-started") {
      return (
        location.pathname.startsWith("/docs") ||
        location.pathname.startsWith("/getting-started")
      );
    }
    return location.pathname.startsWith(path);
  };

  return (
    <nav
      aria-label="Mobile workspace navigation"
      className="mobile-bottom-nav lg:hidden bg-paper/95 border-t border-hairline backdrop-blur-sm"
    >
      {expanded && (
        <div className="grid grid-cols-2 p-3 gap-1 text-sm font-medium border-b border-line">
          {Object.entries({
            FirstMate: "/firstmate",
            Badges: "/badges",
            Support: "/support",
            Sponsorship: "/sponsorship",
            "Contribution Book": "/contribution-book",
          }).map(([label, path]) => {
            const active = isActive(path);
            return (
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                className={`text-left px-3 py-1.5 rounded-lg transition-colors ${
                  active ? "text-action bg-tint font-semibold" : "hover:bg-tint"
                }`}
                key={path}
                onClick={() => {
                  setExpanded(false);
                  navigate(path);
                }}
              >
                {label}
              </button>
            );
          })}
          <ThemeToggle />
        </div>
      )}
      <div className="flex items-center justify-around py-1.5 px-1">
        {navItems.map((item) => {
          const active = isActive(item.path);
          return (
            <button
              key={item.path}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => {
                setExpanded(false);
                if (active && item.path === "/profile") {
                  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                  window.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" });
                } else {
                  navigate(item.path);
                }
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1.5 py-1 rounded-[10px] transition-colors cursor-pointer min-w-0 ${
                active ? "text-action bg-tint" : "text-muted hover:text-ink"
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="text-[11px] font-medium tracking-tight">
                {item.label}
              </span>
            </button>
          );
        })}
        <button
          className="flex flex-col items-center justify-center gap-0.5 text-muted text-[11px] px-2"
          aria-expanded={expanded}
          type="button"
          onClick={() => setExpanded(!expanded)}
        >
          <MoreHorizontal size={16} />
          More
        </button>
      </div>
    </nav>
  );
};

export default MobileBottomNav;
