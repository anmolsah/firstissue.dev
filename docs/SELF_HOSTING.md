# Tech Stack & Self-Hosting Guide

This guide covers the technology stack behind **FirstIssue.dev** and how to run or self-host your own instance locally.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, Tailwind CSS 4, TanStack Query
- **Backend & Auth:** Supabase (PostgreSQL + Row-Level Security, GitHub OAuth, Edge Functions)
- **Caching & Integrations:** GitHub REST & GraphQL APIs, Upstash Redis (Edge caching)

---

## Self-Hosting & Local Setup

### Prerequisites

- Node.js `v20+` and `npm`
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
   Populate `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` (see [`.env.example`](../.env.example) for optional Edge Function variables).

4. **Apply database schema**
   Run the SQL migrations inside [`supabase/`](../supabase/) against your Supabase project.

5. **Start the development server**
   ```bash
   npm run dev
   ```

## Test community issue ranking with Neon

If you self-host FirstIssue.dev and want to change how the Community feed ranks issues, we recommend [Neon](https://neon.com/) as an optional Postgres sandbox. You can try the query below with five fictional issues before changing your own database.

**The app still runs on Supabase** for Postgres, row-level security, GitHub sign-in and Edge Functions. Leave your `.env` file and Supabase project unchanged. The example needs no app credentials, production data or migrations.

1. Create or open a development project in the [Neon Console](https://console.neon.tech/).
2. Open the [SQL Editor](https://neon.com/docs/get-started/query-with-neon-sql-editor) and select a development branch and database.
3. Run the following read-only query. It reproduces the ranking step of [the Community feed](../supabase/migrations/20261207_diverse_community_issues_rpc.sql) without creating any tables.

```sql
WITH issues(id, repo_full_name, issue_number, updated_at_upstream, is_open, source_type) AS (
  VALUES
    (1, 'demo/api', 11, DATE '2026-12-01', true,  'community'),
    (2, 'demo/api', 12, DATE '2026-12-03', true,  'community'),
    (3, 'demo/web', 21, DATE '2026-11-28', true,  'community'),
    (4, 'demo/api', 13, DATE '2026-12-04', false, 'community'),
    (5, 'demo/cli', 31, DATE '2026-12-05', true,  'startup')
), ranked AS (
  SELECT *,
    row_number() OVER (
      PARTITION BY lower(repo_full_name)
      ORDER BY updated_at_upstream DESC, id DESC
    ) AS repo_rank
  FROM issues
  WHERE is_open AND source_type = 'community'
)
SELECT repo_full_name, issue_number, repo_rank
FROM ranked
ORDER BY repo_rank, updated_at_upstream DESC;
```

You should see `demo/api#12`, `demo/web#21`, then `demo/api#11`. Each repository gets one spot before any repository gets a second. The query filters out the closed issue and the startup issue.

To see why the order matters, replace the final line with `ORDER BY updated_at_upstream DESC;` and run it again. Both API issues now appear before the web issue.

If you extend this example with sample tables or indexes, use a [separate Neon branch](https://neon.com/docs/introduction/branching) to compare changes without modifying the parent branch.
