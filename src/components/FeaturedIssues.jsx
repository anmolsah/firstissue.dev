import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, MessageSquare, Layers } from "lucide-react";
import { LANGUAGES } from "../../scripts/seo/languages.mjs";
import fallback from "../data/featured-issues.json";
import { issuePath } from "../utils/issueDeepLink";

const colors = {
  javascript: "#e5b710",
  typescript: "#387ddb",
  python: "#3794ca",
  rust: "#da7647",
  go: "#0bacc5",
};
const popular = Object.keys(colors).map((slug) =>
  LANGUAGES.find((lang) => lang.slug === slug),
);
export default function FeaturedIssues() {
  const [snapshot, setSnapshot] = useState(fallback);
  const [slug, setSlug] = useState("");
  const [failedAvatars, setFailedAvatars] = useState(() => new Set());
  useEffect(() => {
    const abort = new AbortController();
    // Vite serves the latest SEO build under /dist during development.
    const url = import.meta.env.DEV ? "/dist/featured-issues.json" : "/featured-issues.json";
    fetch(url, { signal: abort.signal })
      .then((res) =>
        res.ok && res.headers.get("content-type")?.includes("json")
          ? res.json()
          : null,
      )
      .then((data) => {
        if (!Array.isArray(data?.featured) || !data.date || data.date < fallback.date) return;
        const featured = data.featured.filter(group =>
          LANGUAGES.some(lang => lang.slug === group?.slug) &&
          Array.isArray(group.issues) && group.issues.length &&
          group.issues.every(issue => issue?.repo && issue.number && issue.title && Array.isArray(issue.labels))
        );
        if (featured.length) setSnapshot({ date: data.date, featured });
      })
      .catch(() => {
        /* The bundled snapshot keeps the cards usable if the build feed is unavailable. */
      });
    return () => abort.abort();
  }, []);
  // A partial build may have fresh results for only some languages.
  const source = slug && !snapshot.featured.some(group => group.slug === slug) ? fallback : snapshot;
  const results = source.featured
    .flatMap((group) => {
      const language = LANGUAGES.find((lang) => lang.slug === group.slug);
      if (!language || (slug && slug !== group.slug)) return [];
      return group.issues.map((issue, i) => ({ ...issue, language, i }));
    })
    .sort((a, b) => a.i - b.i)
    .filter(
      (issue, index, all) =>
        all.findIndex((other) => other.id === issue.id) === index,
    )
    .slice(0, 6);
  const directory = "/good-first-issues" + (slug ? "/" + slug : "");
  return (
    <section className="valley-wrap py-12 sm:py-14">
      <h2 className="text-3xl sm:text-[40px] font-bold">Good first issues</h2>
      <div className="flex flex-wrap gap-2 my-6">
        {[{ slug: "", name: "All languages" }, ...popular].map((lang) => {
          const classes =
            "inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border rounded-xl " +
            (slug === lang.slug
              ? "bg-ink text-paper border-ink"
              : "border-line bg-surface hover:bg-tint");
          const content = (
            <>
              {lang.slug ? (
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: colors[lang.slug] }}
                />
              ) : (
                <Layers size={16} />
              )}
              {lang.name}
            </>
          );
          return (
            <button
              key={lang.slug}
              type="button"
              className={classes}
              aria-pressed={slug === lang.slug}
              onClick={() => setSlug(lang.slug)}
            >
              {content}
            </button>
          );
        })}
      </div>
      <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {results.map((issue) => {
          const owner = issue.repo.split("/")[0] || "";
          const avatarSrc = "https://github.com/" + owner + ".png?size=72";
          const avatarFailed = failedAvatars.has(avatarSrc);
          return (
          <li key={issue.id} className="min-w-0">
            <Link
              to={issuePath(issue)}
              className="issue-tile group flex flex-col h-full p-5 sm:p-6 gap-5"
            >
              <div className="flex gap-3 items-center min-w-0">
                {avatarFailed ? (
                  <span
                    aria-hidden="true"
                    className="w-9 h-9 rounded-lg shrink-0 bg-tint text-subtle font-semibold text-xs inline-flex items-center justify-center uppercase select-none"
                  >
                    {owner.slice(0, 2) || "?"}
                  </span>
                ) : (
                  <img
                    loading="lazy"
                    alt=""
                    width="36"
                    height="36"
                    className="rounded-lg shrink-0 bg-tint"
                    src={avatarSrc}
                    onError={() =>
                      setFailedAvatars((prev) => {
                        if (prev.has(avatarSrc)) return prev;
                        const next = new Set(prev);
                        next.add(avatarSrc);
                        return next;
                      })
                    }
                  />
                )}
                <span
                  className="font-semibold text-sm truncate"
                  title={issue.repo}
                >
                  {issue.repo}
                </span>
                <ArrowRight
                  size={17}
                  className="ml-auto shrink-0 text-action motion-safe:group-hover:translate-x-1 transition-transform"
                />
              </div>
              <h3 className="flex-1 font-bold text-xl leading-snug group-hover:text-action [overflow-wrap:anywhere]">
                {issue.title}
              </h3>
              <div className="flex gap-2 items-center overflow-hidden">
                {issue.labels.slice(0, 2).map((label) => (
                  <span
                    key={label}
                    className="min-w-0 truncate px-2.5 py-1 rounded-lg text-xs font-semibold bg-tint text-subtle first:text-action first:bg-action/10"
                  >
                    {label}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2 text-sm text-subtle border-t border-hairline pt-4">
                <span
                  className="size-2.5 rounded-full bg-action"
                  style={{ backgroundColor: colors[issue.language.slug] }}
                />
                <span className="mr-auto font-medium">
                  {issue.language.name}
                </span>
                <span>#{issue.number}</span>
                <MessageSquare
                  aria-label="Comments"
                  size={15}
                  className="ml-2"
                />
                {issue.comments}
              </div>
            </Link>
          </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between mt-6 gap-4">
        <a
          href={directory}
          className="text-action font-semibold inline-flex gap-2 items-center"
        >
          Browse issues by language <ArrowRight size={17} />
        </a>
        <span className="text-muted text-sm">GitHub snapshot · {source.date}</span>
      </div>
    </section>
  );
}
