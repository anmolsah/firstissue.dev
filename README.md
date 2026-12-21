[![FirstIssue.dev — From first issue to first merge. A lime paper plane flies over a mountain range.](docs/media/firstissue-banner.webp)](https://firstissue.dev/)

# FirstIssue.dev

Find a beginner-friendly GitHub issue, get a plan for your first fix, and track your pull request through review and merge.

**[Browse good first issues](https://firstissue.dev/good-first-issues)** · [Contribute to FirstIssue.dev](#contribute-to-firstissuedev) · [24-second intro (MP4)](https://raw.githubusercontent.com/anmolsah/firstissue.dev/main/docs/media/firstissue-intro.mp4) · [Read the guides](https://firstissue.dev/docs)

If FirstIssue.dev helped you find a project or open a pull request, **star this repository** to bookmark it on GitHub.

## Find your first issue

Start with a language you know. You can browse the public directory before signing in.

[JavaScript](https://firstissue.dev/good-first-issues/javascript) · [TypeScript](https://firstissue.dev/good-first-issues/typescript) · [Python](https://firstissue.dev/good-first-issues/python) · [Go](https://firstissue.dev/good-first-issues/go) · [Rust](https://firstissue.dev/good-first-issues/rust) · [All languages](https://firstissue.dev/good-first-issues)

1. **Choose a task.** Open an issue and sign in with GitHub to return to that exact issue in FirstIssue.dev. Check the discussion for recent activity and anyone already working on it.
2. **Plan the change.** Open the Contribution Kit for setup steps and likely files to edit. Compare the suggestions with the project's contributing guide. Ask [FirstMate](https://firstissue.dev/firstmate) if a command or concept is unfamiliar.
3. **Open a pull request.** Explain what changed and how you tested it. If your PR fixes the issue, [link the two on GitHub](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue). In the same repository, you can use `Fixes #123` in the PR description.
4. **Follow your progress.** Check [Status](https://firstissue.dev/status) for updates and explore [contribution badges](https://firstissue.dev/badges). Anyone can preview a badge. Earners can share a link that others can verify.

Already have a few projects in mind? [Explore](https://firstissue.dev/explore) lets you compare repository activity and use Smart Match to find issues that fit your skills. Maintainers can use **Add your project** to submit a repository for consideration.

## Contribute to FirstIssue.dev

Want to work on this site? Pick an open issue below, check the comments for someone already working on it, then leave a comment describing your approach.

| Where to start | Pick this if… |
| --- | --- |
| [First-timers only](https://github.com/anmolsah/firstissue.dev/issues?q=is%3Aissue+is%3Aopen+label%3Afirst-timers-only) | This would be your first contribution to FirstIssue.dev. |
| [Good first issues](https://github.com/anmolsah/firstissue.dev/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) | You want a small task with clear acceptance criteria. |
| [Beginner friendly](https://github.com/anmolsah/firstissue.dev/issues?q=is%3Aissue+is%3Aopen+label%3A%22beginner+friendly%22) | You're comfortable making and testing a focused change. |
| [Help wanted](https://github.com/anmolsah/firstissue.dev/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22) | You can help with a more involved change or edge case. |

Prefer writing? [Improve a contribution guide](firstissue-doc/README.md) or share a setup tip you wish you'd known. For code changes, follow the [contributing guide](docs/CONTRIBUTING.md), keep your PR focused on one issue, and include test notes or screenshots.

## Run locally

Use Git, Node.js 24, npm and a Supabase project for development. Fork this repository, then replace `YOUR_USERNAME` with your GitHub username.

```sh
git clone https://github.com/YOUR_USERNAME/firstissue.dev.git
cd firstissue.dev
npm ci
cp .env.example .env
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` using your development project. Follow the [self-hosting guide](docs/SELF_HOSTING.md) for database setup and GitHub OAuth. Keep service-role keys and private tokens out of browser configuration.

```sh
npm run dev
```

Run the checks relevant to your change before submitting a PR.

```sh
node --test scripts/seo/issueDeepLink.test.mjs scripts/badges.test.mjs
npm run build:app
```

## How it works

The frontend uses React, Vite, Tailwind CSS and TanStack Query. Supabase provides GitHub sign-in, PostgreSQL storage and Edge Functions.

| Area | Source and documentation |
| --- | --- |
| Issue discovery | [Issue quality filters](src/utils/issueQualityFilter.js) · [Repository health](src/utils/repoHealth.js) |
| Contribution tracking | [GitHub sync](supabase/functions/github-sync/index.ts) · [Issue-to-PR attribution](docs/github-attribution.md) |
| FirstMate | [Guide indexing](docs/firstmate-kb-sync.md) · [Knowledge retrieval](supabase/functions/kb-query/index.ts) |
| Badges | [Credential verification](docs/badge-credentials.md) · [Badge rules](src/utils/badgeSystem.js) |

See the [architecture guide](docs/ARCHITECTURE.md) for the broader data flow and the [student guide](docs/STUDENT_GUIDE.md) for a walkthrough of your first contribution.

## Roadmap and support

GitHub is the current focus. The next steps on the roadmap are to bring GitLab and Codeberg issues into the same search, then support self-hosted Forgejo and Gitea instances and curated open source directories. We also plan to offer embeddable issue lists and a public API for maintainers.

[Support the project](https://firstissue.dev/support) · [Funding manifest](public/funding.json) · [MIT license](LICENSE)
