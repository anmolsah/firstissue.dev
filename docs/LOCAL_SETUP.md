# Run FirstIssue.dev locally

You'll need Git, Node.js 24, npm and a Supabase project for development.

## 1. Clone your fork

[Fork FirstIssue.dev](https://github.com/anmolsah/firstissue.dev/fork), then replace `YOUR_USERNAME` with your GitHub username.

```sh
git clone https://github.com/YOUR_USERNAME/firstissue.dev.git
cd firstissue.dev
npm ci
```

If you already have a checkout, run `npm ci` from the repository root.

## 2. Configure the frontend

If you don't already have a `.env` file, copy [`.env.example`](../.env.example) to `.env` in the repository root.

| Shell | Command |
| --- | --- |
| macOS, Linux or Git Bash | `cp .env.example .env` |
| Windows PowerShell | `Copy-Item .env.example .env` |

Replace the two placeholders in `.env` with values from your development project.

```dotenv
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Keep private tokens and service-role keys out of `VITE_` variables. Leave `.env` out of your commits.

For features that need database tables or GitHub sign-in, see the [self-hosting guide](SELF_HOSTING.md) for the Supabase and OAuth prerequisites.

## 3. Start the development server

```sh
npm run dev
```

Open the local URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). If you change `.env`, restart the server so Vite reads the new values.

## 4. Check your changes

Run the checks relevant to your work. These commands test issue links and badges, then build the app.

```sh
node --test scripts/seo/issueDeepLink.test.mjs scripts/badges.test.mjs
npm run build:app
```

For UI changes, check the affected page at mobile and desktop widths. Include screenshots or brief test notes in your pull request.

### Try the Community feed query in Neon

Working on issue ranking? We recommend [Neon](https://neon.com/) for an optional SQL check that runs in your browser. Follow the [self-hosting walkthrough](SELF_HOSTING.md#test-community-issue-ranking-with-neon) to run the query with sample data. You can skip this step for UI changes.

For a quick regression check, change the fictional `demo/web` issue from `true` to `false` in the sample and run it again. Only `demo/api#12` and `demo/api#11` should remain. Include the order you observed in your pull request if you change the ranking logic.

This checks the query in isolation. Keep your Supabase settings from [step 2](#2-configure-the-frontend) for testing the full application.

[Contributing guide](CONTRIBUTING.md) · [Back to the README](../README.md)
