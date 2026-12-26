import React from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Menu, X, Star } from "lucide-react";
import { ThemeToggle } from "./Valley";
import { BrandLogo } from "./BrandMark";

const Navbar = ({ user, signOut }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = React.useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
    setIsOpen(false);
  };

  const isActive = (path) =>
    path === "/"
      ? location.pathname === "/"
      : location.pathname.startsWith(path);

  const publicLinks = [
    { to: "/explore", label: "Explore" },
    { to: "/contribution-book", label: "Contribution Book" },
    { to: "/firstmate", label: "FirstMate" },
    { to: "/docs", label: "Docs" },
    { to: "/support", label: "Support" },
    { to: "/sponsorship", label: "Sponsorship" },
  ];

  const authLinks = [
    { to: "/explore", label: "Explore" },
    { to: "/contribution-book", label: "Contribution Book" },
    { to: "/firstmate", label: "FirstMate" },
    { to: "/badges", label: "Badges" },
    { to: "/bookmarks", label: "Bookmarks" },
    { to: "/status", label: "Status" },
    { to: "/profile", label: "Profile" },
  ];

  const links = user ? authLinks : publicLinks;
  const menu = React.useRef(null);
  React.useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);
  React.useEffect(() => {
    if (!isOpen) return;
    // On the document, because not every browser focuses a clicked button.
    const closeOnEscape = (event) => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      menu.current?.focus();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isOpen]);
  const renderLink = ({ to, label }) => (
    <Link
      key={to}
      to={to}
      onClick={() => setIsOpen(false)}
      aria-current={isActive(to) ? "page" : undefined}
      className="flex items-center py-3 lg:py-0 lg:h-full hover:text-action"
    >
      {label}
    </Link>
  );
  return (
    <header className="fixed inset-x-0 top-0 z-50 bg-surface border-b border-hairline">
      <nav
        aria-label="Primary navigation"
        className="valley-wrap valley-nav text-[15px] font-semibold"
      >
        <Link to="/" aria-label="FirstIssue.dev home">
          <BrandLogo size="lg" />
        </Link>
        <div className="hidden lg:flex items-center gap-5 xl:gap-7 h-full">
          {links.map(renderLink)}
        </div>
        <div className="flex items-center gap-1 sm:gap-3">
          <ThemeToggle />
          {!user && (
            <a
              href="https://github.com/anmolsah/firstissue.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden xl:inline-flex gap-2 items-center rounded-xl border border-line px-4 py-2 hover:bg-tint"
            >
              <Star size={16} /> Star
            </a>
          )}
          {user ? (
            <button
              type="button"
              className="text-subtle text-sm hover:text-action"
              onClick={handleSignOut}
            >
              Sign out
            </button>
          ) : (
            <Link
              className="bg-action text-on-action rounded-xl py-2.5 px-3 sm:px-5 text-sm hover:bg-action-hover"
              to="/login"
            >
              Sign in
            </Link>
          )}
          <button
            type="button"
            className="lg:hidden p-1 sm:p-2"
            ref={menu}
            aria-label="Toggle navigation"
            aria-expanded={isOpen}
            aria-controls="mobile-navigation"
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
        {isOpen && (
          <div
            id="mobile-navigation"
            className="absolute inset-x-0 top-full bg-surface border-y border-line px-[5%] shadow-lg max-h-[80dvh] overflow-auto lg:hidden"
          >
            {links.map(renderLink)}
            {(user ? publicLinks : authLinks)
              .filter(
                (l) =>
                  !links.some((item) => item.to === l.to) &&
                  (user || l.to === "/badges"),
              )
              .map(renderLink)}
          </div>
        )}
      </nav>
    </header>
  );
};

export default Navbar;
