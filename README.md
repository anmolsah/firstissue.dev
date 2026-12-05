# FirstIssue.dev

**FirstIssue.dev** is an open-source contributor onboarding and PR lifecycle platform built to bridge the gap between engineers making their first contributions and maintainers who need high-signal, well-prepared pull requests.

Live Platform: [https://firstissue.dev](https://firstissue.dev) · License: [MIT](LICENSE) · Funding Manifest: [`funding.json`](public/funding.json)

---

## Why FirstIssue.dev Exists

Traditional `"good first issue"` boards only scrape GitHub labels—often sending unprepared newcomers to stale issues or overwhelming maintainers with low-context pull requests. FirstIssue.dev addresses both sides of the ecosystem:

- **Issue Quality & Repo Health Scoring:** Filters out abandoned issues, already-linked PRs, and inactive repositories (`src/utils/issueQualityFilter.js`, `src/utils/repoHealth.js`).
- **Skill-to-Issue Smart Match:** Ranks open issues against a developer's actual language and framework stack rather than generic keyword matching (`src/services/smartMatch.js`).
- **Pre-PR Contribution Kits & FirstMate Copilot:** Walks contributors through repository structure, setup steps, and pre-PR diff review before they submit code—reducing maintainer review burden.
- **End-to-End GitHub PR Lifecycle Sync:** Automatically links claimed issues to opened and merged pull requests (`src/services/githubSync.js`) and compiles verified Proof-of-Work developer portfolios.

---

## Multi-Forge Roadmap (Beyond GitHub)

Open source does not live on a single platform. FirstIssue.dev is expanding from a GitHub-only workflow into a **forge-agnostic contribution discovery and onboarding engine** ("find your first contribution, regardless of where the project is hosted"):

1. **Unified Multi-Forge Issue & MR/PR Normalizer (PostgreSQL / Supabase):** Normalizing issues, labels, languages, and merge/pull requests under a composite `(provider, instance_url, repository, issue_number)` schema with incremental syncs and automated stale-issue pruning.
2. **GitLab & Codeberg Support (Priority 1 & 2):** Indexing public repositories and beginner-friendly issues across `gitlab.com` and `codeberg.org` (Forgejo REST API).
3. **Self-Hosted Forgejo / Gitea & Curated FOSS Registries (Priority 3):** Supporting independent community Git instances alongside curated directories (`Up For Grabs`, `For Good First Issue`, and `funding.json` manifests).
4. **Embeddable Maintainer Onboarding Widgets & Public API:** Helping open-source organizations attract prepared contributors directly from their READMEs and docs.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, Tailwind CSS 4, TanStack Query
- **Backend & Auth:** Supabase (PostgreSQL + Row-Level Security, GitHub OAuth, Edge Functions)
- **Caching & Integrations:** GitHub REST API, Upstash Redis (Edge caching)

---

## Self-Hosting & Local Setup

### Prerequisites
- Node.js `v18+` and `npm`
- A [Supabase](https://supabase.com) project (free tier works)
- A GitHub OAuth App (configured in Supabase Auth)

### Quick Start

1. **Clone the repository**
   ```bash
   git clone https://github.com/anmolsah/firstissue.dev.git
   cd firstissue.dev
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Populate `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` (see [`.env.example`](.env.example) for optional Edge Function variables).

4. **Apply database schema**
   Run the SQL migrations inside [`supabase/`](supabase/) against your Supabase project.

5. **Start the development server**
   ```bash
   npm run dev
   ```

---

## Documentation

Comprehensive guides are available in [`docs/`](docs/) and [`firstissue-doc/`](firstissue-doc/):
- [System Architecture](docs/ARCHITECTURE.md) — GitHub sync pipeline, data flow, and Edge Function architecture.
- [Contributing Guidelines](docs/CONTRIBUTING.md) — Code standards, local setup, and pull request workflow.
- [Student Onboarding Guide](docs/STUDENT_GUIDE.md) — Step-by-step guide to making a high-quality first contribution.
- [FirstIssue Docs Contribution Guide](firstissue-doc/README.md) — Contribute developer guides directly to `/docs`.

---

## Sustainability & Open Source Funding

FirstIssue.dev is 100% open-source under the MIT License and fully self-hostable. You can inspect our machine-readable funding manifest and 12-month open-source roadmap in [`public/funding.json`](public/funding.json) (hosted at `https://firstissue.dev/funding.json`).

## License

Licensed under the [MIT License](LICENSE).
