# Cadence — All-in-One Social Media Manager

Cadence is built inside the `/social-media` workspace of this Next.js 15 App Router application, accessible via the **🎓** icon in the top navigation bar.

## Setup Steps

1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Configure environment variables (copy `.env.example` to `.env` / `.env.local`):
   ```bash
   cp .env.example .env
   ```
3. Initialize SQLite database & seed demo creators, posts, trends, and analytics:
   ```bash
   npx prisma generate
   npx prisma db push
   npx tsx prisma/seed.ts
   ```
4. Start the development server:
   ```bash
   pnpm dev
   ```
5. Open `http://localhost:3000/social-media` (demo login at `/social-media/login`: `demo@cadence.app` / `cadence123`).

## Environment Variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | SQLite path (`file:./dev.db`) or PostgreSQL connection string |
| `NEXTAUTH_SECRET` | Session encryption secret for NextAuth |
| `NEXTAUTH_URL` | App base URL (`http://localhost:3000`) |
| `YOUTUBE_API_KEY` | Optional official YouTube Data API key for live trends |
| `REDDIT_CLIENT_ID` / `REDDIT_CLIENT_SECRET` | Optional official Reddit API credentials |
| `GOOGLE_TRENDS_API_KEY` | Optional official Google Trends provider key |

## Swapping Mock Providers for Real APIs

- **Trends (`lib/social/providers/trends.ts`)**: Implement the `TrendProvider` interface (`getTrends(query)`) using official APIs and return your implementation inside `getTrendProvider()` when the corresponding env keys are present.
- **Analytics (`lib/social/providers/analytics.ts`)**: Implement the `AnalyticsProvider` interface (`getCreatorAnalytics(creatorId, days)`) or use the built-in **CSV Import** button on `/social-media/analytics` to load real exported metrics.

## Roadmap

- OAuth social account publishing integrations (Meta Graph API, YouTube Data API, LinkedIn Marketing API)
- Team role permissions & client approval links
- AI caption & hashtag generator wired to existing `GROQ_API_KEY`
- PostgreSQL migration for multi-tenant cloud deployment
