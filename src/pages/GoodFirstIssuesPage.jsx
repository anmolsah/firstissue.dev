import { Panorama } from "../components/Valley";
import React from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, ArrowUpRight, CircleDot } from "lucide-react";
import { issuePath } from "../utils/issueDeepLink";
import { LANGUAGES } from "../../scripts/seo/languages.mjs";
import NotFoundPage from "./NotFoundPage";

const base = "/good-first-issues";
const site = "https://firstissue.dev";

function StructuredData({ lang, issues }) {
  const crumbs = [["Home", "/"], ["Good First Issues", base]];
  if (lang) crumbs.push([lang.name, base + "/" + lang.slug]);
  const items = lang ? issues.map(issue => ({
    title: issue.title, url: `${site}${base}/${lang.slug}#issue-${issue.id}`,
  })) : LANGUAGES.map(l => ({
    title: l.name, url: site + base + "/" + l.slug,
  }));
  const graph = [{
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map(([name, path], i) => ({
      "@type": "ListItem", position: i + 1, name, item: site + path,
    })),
  }];
  if (items.length) graph.push({
    "@type": "ItemList",
    numberOfItems: items.length,
    itemListElement: items.map(({ title, url }, i) => ({
      "@type": "ListItem", position: i + 1, name: title, url,
    })),
  });
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json.replace(/</g, "\\u003c") }} />;
}

function LanguageLinks({ current }) {
  return (
    <nav aria-label="Browse by language" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mt-6">
      {LANGUAGES.filter(l => l !== current).map(l => (
        <a key={l.slug} href={base + "/" + l.slug}
          className="group flex items-center justify-between p-4 bg-surface rounded-[10px] border border-line hover:border-action/60 transition-colors">
          {l.name}
          <ArrowUpRight aria-hidden size={16} className="text-muted group-hover:text-action" />
        </a>
      ))}
    </nav>
  );
}

function IssueList({ lang, issues, date }) {
  const query = new URLSearchParams({ language: lang.gh });
  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
        <h2 className="text-xl font-semibold">Open {lang.name} issues</h2>
        {issues.length > 0 && (
          <span className="text-xs text-subtle">{issues.length} issues · Checked <time dateTime={date}>{date}</time></span>
        )}
      </div>
      {issues.length > 0 && (
        <p className="mb-4 text-sm text-subtle">
          Browse freely. Sign in to open an issue in FirstIssue.dev and track your pull request.
        </p>
      )}
      {issues.length > 0 ? (
        <div className="divide-y divide-line border border-line rounded-[10px] bg-surface">
          {issues.map(issue => (
            <article key={issue.id} id={`issue-${issue.id}`} className="scroll-mt-20 flex gap-3 p-4 sm:p-5 hover:bg-wash transition-colors">
              <CircleDot aria-hidden size={17} className="shrink-0 text-action mt-0.5" />
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="font-mono text-xs text-subtle">{issue.repo} #{issue.number}</p>
                <h3 className="font-semibold mt-1">
                  <Link className="hover:text-action" to={issuePath(issue)} rel="nofollow">
                    {issue.title} <ArrowRight aria-hidden size={15} className="inline text-muted" />
                  </Link>
                </h3>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-subtle">
                  {issue.labels.slice(0, 4).map(label => (
                    <span key={label} className="border border-line rounded px-2 py-1">{label}</span>
                  ))}
                  {issue.comments} {issue.comments === 1 ? "comment" : "comments"}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="border border-line rounded-[10px] bg-surface p-5 text-sm text-subtle">
          No matching open {lang.name} issues are included in this snapshot right now. Browse live issues using the link below.
        </p>
      )}
      <Link to={"/explore?" + query} rel="nofollow"
        className="mt-3 inline-flex items-center gap-2 bg-action text-on-action hover:bg-action-hover rounded-[10px] px-4 py-3 font-semibold text-sm">
        Explore {lang.name} issues <ArrowRight aria-hidden size={16} />
      </Link>
    </section>
  );
}

function readSnapshot() {
  const payload = document.getElementById("issue-snapshot");
  return payload ? JSON.parse(payload.textContent) : {};
}

export default function GoodFirstIssuesPage({ snapshot = readSnapshot() }) {
  const { slug } = useParams();
  const lang = LANGUAGES.find(l => l.slug === slug);
  if (slug && !lang) return <NotFoundPage />;
  const issues = snapshot.slug === slug ? snapshot.issues || [] : [];
  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 sm:pt-32 pb-20">
      <StructuredData lang={lang} issues={issues} />
      <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-sm text-subtle mb-6">
        <a href="/" className="hover:text-action">Home</a> /
        {lang ? <><a href={base} className="hover:text-action">Good First Issues</a> / {lang.name}</> : "Good First Issues"}
      </nav>
      <Panorama cls="mb-6">
        <h1>
        Good First Issues {lang ? <>in <span className="text-action">{lang.name}</span></> : "by Language"}
        </h1>
      </Panorama>
      <p className="max-w-2xl mt-4 leading-7 text-subtle">
        {lang ? lang.intro : "Choose a language to find beginner-friendly GitHub issues and learn how to set up your first project."}
      </p>
      {lang && (
        <>
          <IssueList lang={lang} issues={issues} date={snapshot.date} />
          <section className="my-12 py-8 border-y border-line">
            <h2 className="text-xl font-semibold">How to contribute to a {lang.name} project</h2>
            <p className="mt-4 text-subtle leading-7">{lang.setup}</p>
            <ul className="mt-4 list-disc pl-5 space-y-2 marker:text-action text-subtle">
              {lang.tips.map(tip => <li key={tip}>{tip}</li>)}
            </ul>
            <a className="inline-block mt-5 text-sm text-action hover:underline" href="/explore">Explore all issues →</a>
          </section>
          <h2 className="text-xl font-semibold">Other languages</h2>
        </>
      )}
      <LanguageLinks current={lang} />
    </main>
  );
}
