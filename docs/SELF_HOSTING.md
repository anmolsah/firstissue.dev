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
   Populate `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` (see [`.env.example`](../.env.example) for optional Edge Function variables).

4. **Apply database schema**
   Run the SQL migrations inside [`supabase/`](../supabase/) against your Supabase project.

5. **Start the development server**
   ```bash
   npm run dev
   ```
