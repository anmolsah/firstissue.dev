import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Github, Star } from "lucide-react";
import { BrandLogo } from "./BrandMark";
import { useSeason } from "../hooks/useSeason";
import { useInView } from "../hooks/useInView";

const groups = [
  {
    title: "Discover",
    links: [
      ["Explore", "/explore"],
      ["Good First Issues", "/good-first-issues"],
      ["FirstMate", "/firstmate"],
      ["Badges", "/badges"],
    ],
  },
  {
    title: "Resources",
    links: [
      ["Contribution Book", "/contribution-book"],
      ["Docs", "/docs"],
      ["Status", "/status"],
    ],
  },
  {
    title: "Community",
    links: [
      ["Support", "/support"],
      ["Sponsorship", "/sponsorship"],
    ],
  },
];

function SeasonalMotion({ season }) {
  const layer = useRef(null);
  const inView = useInView(layer);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  const count = season === "winter" ? 24 : 12;
  return (
    <div ref={layer} className={`footer-motion ${season}`}>
      {inView && visible && Array.from({ length: count }, (_, i) => (
        // Stagger the paths and start partway through each loop, without a frame timer.
        <i key={i} style={{
          left: `${(i * 38.2 + 4) % 100}%`,
          "--wind": `${(i * 7) % 11 - 5}cqw`,
          "--scale": 0.65 + (i % 5) * 0.1,
          animationDuration: `${(season === "summer" ? 5 : 9) + (i * 3.7) % 6}s`,
          animationDelay: `-${1 + i * 2.3}s`,
        }} />
      ))}
    </div>
  );
}

export default function Footer() {
  const { season, year } = useSeason();
  return (
    <footer className="bg-surface border-t border-line">
      <div className="valley-wrap">
        <div className="grid gap-9 py-10 sm:py-12 lg:grid-cols-[minmax(220px,1fr)_2.2fr]">
          <div className="flex flex-col items-start gap-5">
            <Link
              to="/"
              className="inline-flex items-center"
              aria-label="FirstIssue.dev home"
            >
              <BrandLogo size="lg" />
            </Link>
            <a
              href="https://github.com/anmolsah/firstissue.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold whitespace-nowrap bg-ink text-paper shadow-sm hover:bg-action hover:text-on-action transition-colors"
            >
              <Github size={18} aria-hidden="true" />
              Star on GitHub
              <Star
                size={17}
                className="fill-amber-400 text-amber-400"
                aria-hidden="true"
              />
            </a>
          </div>
          <nav
            aria-label="Footer navigation"
            className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-6 text-sm"
          >
            {groups.map((group) => (
              <div key={group.title}>
                <h2 className="font-bold text-base mb-3">{group.title}</h2>
                <ul className="space-y-2 text-subtle">
                  {group.links.map(([label, href]) => (
                    <li key={href}>
                      {href === "/good-first-issues" ? (
                        <a
                          href={href}
                          className="inline-flex items-center hover:text-action hover:underline"
                        >
                          {label}
                        </a>
                      ) : (
                        <Link
                          to={href}
                          className="inline-flex items-center hover:text-action hover:underline"
                        >
                          {label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline py-5 text-sm text-muted">
          <p>© {year} FirstIssue.dev</p>
          <div className="flex gap-5">
            <Link to="/privacy" className="hover:text-action">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-action">
              Terms
            </Link>
          </div>
        </div>
      </div>
      <div className="footer-landscape" aria-hidden="true">
        <img
          src={`/seasons/${season}.webp`}
          srcSet={`/seasons/${season}-small.webp 960w, /seasons/${season}.webp 2172w`}
          sizes="100vw"
          width="2172" height="724" alt=""
          loading="lazy" decoding="async" fetchPriority="low"
        />
        <SeasonalMotion season={season} />
        <span className="wordmark">FirstIssue.dev</span>
      </div>
    </footer>
  );
}
