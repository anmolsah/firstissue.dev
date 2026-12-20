# FirstIssue.dev — Full Content for AI Engines

> Ship your first merged open-source pull request. Curated active GitHub issues vetted for starter clarity, paired with AI Smart Match, Contribution Kits, Repo Health scores, Community Projects, and verifiable Proof of Work credentials. Created by Anmol Sah.

---

## What is FirstIssue.dev?

FirstIssue.dev is an open-source developer platform built to help beginners, students, and practicing engineers ship their first (and next) merged open-source pull requests. Instead of dumping raw, stale GitHub search results, FirstIssue.dev vets repositories for maintainer responsiveness (Repo Health), pairs issues with AI-generated Contribution Kits, indexes community-submitted projects, and turns merged PRs and shipped projects into a verifiable public developer portfolio.

### Pricing Model
- **Core ($0 / free forever)**: Full access to Explore (curated issues, startup orgs, trusted repos, and community projects), real-time GitHub contribution tracking, activity heatmap, 20 contribution badges, public developer profile (`/u/<username>`), live Projects showcase, Proof of Work verification, free preview of AI Smart Match (top 2 matches), and free daily quota for Contribution Kits and FirstMate AI Copilot.
- **Supporter ($9/mo)**: Full AI Smart Match ranked queue (up to 20 matches with instant re-scans), unlimited Contribution Kits, Pre-Submit `git diff` review, and higher/unlimited FirstMate AI Copilot usage.

---

## Core Features

1. **Explore & Multi-Source Issue Discovery (`/explore`)**:
   - Aggregates active, unassigned open GitHub issues from curated Trusted Repos, Startup Orgs, Community Projects, and live GitHub search.
   - Filters out assigned, archived, locked, stale (>120d with 0 comments), and noise-labeled (`wontfix`, `duplicate`, `invalid`, `needs-triage`) issues.
   - Filter by programming language, label, task type (Bug fix, Docs, Tests, Feature), and repository health.

2. **AI Smart Match ("Detect -> Confirm -> Match")**:
   - Scans a developer's public GitHub repositories and manifests (`package.json`, `requirements.txt`, `pyproject.toml`, `Cargo.toml`, `go.mod`) plus external PR history.
   - Pre-fills a 10-second 3-step confirmation saved to the user's account (`profiles.smart_match_preferences`):
     1. **Your stack** (1–3 languages/frameworks from a searchable catalog).
     2. **Kind of work** (Bug fixes, UI / frontend, Documentation, Tests, Small features) — automatically mapped to the right GitHub labels.
     3. **Time budget** (Quick win <2h, A weekend, Something deeper) + optional **"Prioritize maintainers who merge PRs quickly"** toggle powered by Repo Health merge-rate metrics.
   - Queries `indexed_issues` first, supplements with live per-language GitHub searches with automatic widening fallback, pre-ranks deterministically (stack fit, goal fit, time fit, repo health, clarity, claim risk, repo diversity), and ranks with xAI Grok for personalized 1-sentence match reasons.
   - Clicking **Re-analyze** bypasses server cache and excludes previously shown issues to return fresh recommendations.

3. **Community Projects & Maintainer Submissions**:
   - Open-source maintainers can submit their repositories directly via the "Add your project" modal on the landing page or Explore page.
   - Approved community repositories are synced by background workflows into `public.indexed_issues`, surfacing their beginner-friendly issues with a **Community** badge in Explore and Smart Match without hitting live GitHub rate limits.

4. **Contribution Kit & Pre-Submit Diff Review**:
   - Available on any issue card in Explore or Smart Match.
   - Generates a structured Contribution Kit: plain-English problem summary, exact local clone/install/test commands, likely files to inspect, a checklist, and a polite starter comment template.
   - **Pre-Submit Diff Review (Supporter)**: Paste `git diff` before opening a PR to check project conventions, missing tests, and edge cases with a verdict (`likely-accept`, `needs-work`, `likely-reject`).

5. **Repo Health Scoring**:
   - Scores repositories (0–100) using recent commit/push activity, 30-day PR merge rate, median PR merge turnaround time, and `CONTRIBUTING.md` availability.
   - Surfaces clear tiers (`healthy`, `moderate`, `slow`) directly on issue cards so beginners avoid abandoned repositories.

6. **Live Projects Showcase & Developer Profiles (`/profile` & `/u/<username>`)**:
   - **Dynamic Contribution Stats**: Automatically synced from GitHub into Supabase (`Merged PRs`, `In Progress`, `Applied`, `Success Rate`, and contribution activity heatmap).
   - **Projects Section**: Developers can add and showcase their own shipped projects with descriptions, tech stacks, live demo URLs, and GitHub repo links on their public portfolio.
   - **Social Links & College/Bio**: Customizable profile with GitHub, LinkedIn, X/Twitter, personal website, and college info.

7. **Proof of Work & 20 contribution badges**:
   - **Proof of Work**: Verify merged Pull Requests as permanent, shareable credentials with quantified impact metrics.
   - **20 contribution badges**: Includes First Contribution, First Merge, Active/Dedicated/Prolific/Elite Contributor, Merge Master/Champion/Legend, Centurion, Week Warrior, Month Master, Perfect Score, Early Adopter, Verified Contributor, Impact Maker, Proof of Work Legend, Project Builder, Project Architect, and FirstMate Mentor.

8. **FirstMate AI Copilot (`/firstmate`)**:
   - RAG-powered AI assistant with open-source documentation knowledge and community-learned solutions (`ai_learned_solutions`) that helps developers navigate unfamiliar repos, resolve Git issues, and prepare PRs.

9. **First-Party PR Attribution**:
   - Tracks outbound issue clicks (`explore`, `smart_match`, `bookmarks`, `status`) and cross-matches them with synced/verified merged PRs (`discovered_on_firstissue` and `attributed_via`) to measure real open-source impact.

### Supported Programming Languages

JavaScript, TypeScript, Python, Go, Rust, Java, C++, C#, Ruby, PHP, Swift, Kotlin, Dart, Scala, Elixir, Haskell, Clojure, R, Shell/Bash, Lua, HTML, CSS, SQL, and more.

---

## Frequently Asked Questions

### How do I find my first open source issue?
Sign in with GitHub at https://firstissue.dev, open Explore or AI Smart Match, confirm your stack and work goal (e.g., Bug fixes, Docs, Tests, UI/frontend, or Small features), and pick an unclaimed issue with a high Repo Health score. Open its Contribution Kit to get exact setup commands and likely files to edit.

### Can open-source maintainers list their own projects on FirstIssue.dev?
Yes! Maintainers can submit their GitHub repository via "Add your project" on the landing page or Explore page. Once approved, FirstIssue.dev automatically indexes the repo's open beginner-friendly issues into the Community Projects pool in Explore and Smart Match.

### How does AI Smart Match work?
Smart Match uses a "Detect -> Confirm -> Match" flow. It analyzes your public GitHub repositories and dependency manifests, pre-fills your top 1–3 technologies, and asks what kind of work you want and how much time you have (plus an optional fast-merging maintainer filter). It then ranks indexed and live GitHub issues using deterministic scoring + xAI Grok explanations.

### What is a Contribution Kit?
A Contribution Kit is an AI-generated onboarding brief for a specific GitHub issue. It includes a plain-English summary, local setup and test commands, likely files to inspect, a step-by-step checklist, and a Pre-Submit Diff Review tool to check your `git diff` before opening a PR.

### Is FirstIssue.dev free?
Yes — the Core platform is $0 forever (Explore, Community Projects, GitHub contribution tracking, 20 contribution badges, Proof of Work, Live Projects portfolio, public profile, and free previews/quotas for Smart Match, Contribution Kits, and FirstMate). An optional $9/mo Supporter plan unlocks the full 20-issue Smart Match queue, unlimited Contribution Kits, Pre-Submit Diff Review, and unlimited FirstMate AI.

### Are badges and contribution stats saved to my account or only locally?
Your profile calculates badges from your activity. Sign in to review milestones and download personalized artwork.

---

## Platform Architecture

- **Frontend**: React 19, Vite, Tailwind CSS 4, TanStack Query
- **Backend**: Supabase (PostgreSQL, Row Level Security, Auth, Deno Edge Functions)
- **Caching & Indexing**: Upstash Redis + `public.indexed_issues` (automated background sync for Trusted Repos, Startup Orgs, and Community Projects)
- **AI Services**: xAI Grok (Smart Match ranking & Contribution Kits) + RAG-powered FirstMate AI Copilot
- **Hosting & SEO**: Vercel, static programmatic SEO pages (`/good-first-issues/<language>`), public developer profiles (`/u/<username>`), `llms.txt` / `llms-full.txt`

---

## Contact & Links

- **Website**: https://firstissue.dev
- **Explore**: https://firstissue.dev/explore
- **Good First Issues Directory**: https://firstissue.dev/good-first-issues
- **FirstMate AI**: https://firstissue.dev/firstmate
- **Documentation**: https://firstissue.dev/docs
- **Support & Pricing**: https://firstissue.dev/support
- **GitHub Repository**: https://github.com/anmolsah/firstissue.dev
- **Creator**: Anmol Sah (@anmolsah)

---

# Contribution guides

<!-- GUIDES -->
