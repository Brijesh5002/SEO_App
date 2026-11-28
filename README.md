# 🌐 SEO Insight & Cadence — Developer Guide & README

Welcome to **SEO Insight & Cadence**! This Next.js 15 (App Router) application combines two local-first workspaces in a single modern SaaS interface:

1. **SEO Insight (`/dashboard`)** — A multi-provider SEO intelligence & technical audit platform powered by **SerpAPI**, **ScraperAPI**, **Bright Data**, **Google PageSpeed Insights**, **Open PageRank**, and **Groq (Llama 3.3)**.
2. **Cadence (`/social-media`)** — An all-in-one Social Media Manager (accessible via the **🎓** icon in the top navigation bar) featuring **Trends Explorer**, **Platform Launcher**, **Content Calendar Planner**, **Management Tools Hub**, and **Creator Analytics**.

---

## 🏗️ Functional Architecture

### 1. SEO Insight Multi-Provider Audit Pipeline

```mermaid
flowchart TD
    User(["User (Browser)"]) -->|Next.js 15 UI| Frontend["Dashboard (/dashboard)"]

    subgraph API_Layer ["API Layer (Next.js Routes)"]
        ScrapeAPI["/api/scrape (Starts Crawl + Analysis)"]
        JobAPI["/api/jobs/:id (Polls Status)"]
        StatsAPI["/api/stats (Live Analytics)"]
        ChatAPI["/api/chat (AI Assistant)"]
    end

    subgraph Crawler ["9-Vector Parallel Crawler (lib/crawler/index.ts)"]
        OnPage["On-Page + ScraperAPI JS Render (lib/crawler/onpage.ts)"]
        Serp4x["4x SerpAPI Vectors (lib/scraper.ts)"]
        BrightData["Bright Data Perplexity (lib/brightdata.ts)"]
        PSI["Google PSI + Live HTTP Timing (lib/crawler/performance.ts)"]
        Tech["Technical & SSL Checks (lib/crawler/technical.ts)"]
        Auth["Open PageRank + Authority (lib/crawler/authority.ts)"]
    end

    subgraph Orchestration ["Enrichment, Scoring & Validation"]
        AnalysisEngine["Analysis & Concurrency Lock (lib/analysis.ts)"]
        UnifiedScoring["Unified Scoring & Confidence (lib/scoring.ts)"]
        Zod["Zod Schema Validation (lib/seo-schema.ts)"]
    end

    subgraph Data_Layer ["Local Persistence"]
        JobsDB[("SQLite / JSON Store (data/jobs.db)")]
    end

    Frontend -->|POST| ScrapeAPI
    Frontend -->|GET| JobAPI
    Frontend -->|GET| StatsAPI
    Frontend -->|POST| ChatAPI

    ScrapeAPI --> OnPage & Serp4x & BrightData & PSI & Tech & Auth
    OnPage & Serp4x & BrightData & PSI & Tech & Auth --> AnalysisEngine
    AnalysisEngine --> UnifiedScoring
    UnifiedScoring --> Zod
    Zod --> JobsDB
    JobAPI <--> JobsDB
    StatsAPI <--> JobsDB
```

### 2. Cadence Social Media OS (`/social-media`)

- **Home Dashboard (`/social-media`)**: Today's scheduled posts, top 5 trending items, cross-creator stats, and quick actions.
- **Trends Explorer (`/social-media/trends`)**: 7 platform tabs (YouTube, Instagram, X, TikTok, LinkedIn, Reddit, Google Trends), niche/country/time filters, mini sparklines, **Save idea**, and **Add to calendar**. Uses `TrendProvider` (`MockTrendProvider` labeled **Demo data** by default).
- **Platform Launcher (`/social-media/launcher`)**: 10 creator studio deep-links with pin/unpin, drag-and-drop reordering, and custom links.
- **Content Calendar Planner (`/social-media/calendar`)**: FullCalendar month/week/day views with drag-and-drop rescheduling, post composer modal, color-coding by status or platform, "Plan Next 7 Days" gap analyzer, daily/weekly checklist, browser notification reminders, and `.ics` export.
- **Management Tools Hub (`/social-media/tools`)**: Categorized directory (Scheduling, Design, Video, Analytics, Hashtags & SEO, Caption & AI, Link-in-bio) with search, favorites, and custom tool support.
- **Creator Analytics (`/social-media/analytics`)**: Multi-creator KPIs, Recharts line/bar/donut/heatmap charts, side-by-side 2-creator comparison, date range picker, **CSV import**, and **CSV / PDF** export.

---

## ⚠️ Important Developer Guidelines

> [!WARNING]
> **Groq Rate Limits & Concurrency Lock**
> `lib/analysis.ts` uses an in-memory FIFO concurrency lock (`acquireLock()` / `releaseLock()`) so at most one LLM inference hits the Groq Free Tier at a time. **Do not remove this lock.**

> [!CAUTION]
> **LLM Output & Zod Validation**
> Always pass AI JSON responses through `seoReportSchema.parse()` (`lib/seo-schema.ts`). `lib/analysis.ts` also runs `enrichFromCrawl()`, `computeUnifiedSeoScores()`, `computeConfidenceScore()`, and `sanitizeReportStrings()` before saving.

> [!IMPORTANT]
> **Official-API-Safe Social Data**
> Cadence never scrapes social platforms. `TrendProvider` (`lib/social/providers/trends.ts`) and `AnalyticsProvider` (`lib/social/providers/analytics.ts`) default to seeded mock data clearly labeled **"Demo data"** in the UI, and support CSV import or official API keys.

---

## 🔌 External Integrations

1. **SerpAPI (`SERP_API_KEY`)** — `lib/scraper.ts` runs 4 parallel Google SERP vectors per domain: primary rankings + related searches + People Also Ask, third-party citations (`"domain" -site:domain`), competitors/alternatives, and indexed sub-pages (`site:domain`).
2. **ScraperAPI (`SCRAPERAPI_API_KEY`)** — `lib/crawler/onpage.ts` runs a fast direct HTTP crawl first and automatically escalates to ScraperAPI (`render=true`) when blocked (`403`/`429`/login wall) or JS-rendered (`wordCount < 50`).
3. **Bright Data (`BRIGHTDATA_API_KEY`)** — `lib/brightdata.ts` runs a bounded Perplexity dataset enrichment (`fetchBrightDataInsights`, 45s max wait) alongside SerpAPI and ScraperAPI.
4. **Groq (`GROQ_API_KEY`) & Google Gemini (`GOOGLE_GENERATIVE_AI_API_KEY`)** — Fast structured JSON report generation (`llama-3.3-70b-versatile`) with Gemini fallback and interactive AI chat (`/api/chat`).
5. **Google PageSpeed Insights (`GOOGLE_PSI_API_KEY`, optional)** — `lib/crawler/performance.ts` queries mobile + desktop PSI and falls back to live HTTP TTFB/timing estimates when PSI is rate-limited or timed out.
6. **Open PageRank (`OPEN_PAGERANK_API_KEY`, optional)** — `lib/crawler/authority.ts` fetches domain authority with an algorithmic fallback when unavailable.

---

## 🚀 How to Run the Project Locally

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (for Prisma CLI) and `.env.local` (for Next.js):
```bash
cp .env.example .env
cp .env.example .env.local
```

Key variables:
```env
# Database (SQLite for local dev; swap to PostgreSQL for production)
DATABASE_URL="file:./dev.db"

# NextAuth (for Cadence /social-media/login)
NEXTAUTH_SECRET="your-random-secret"
NEXTAUTH_URL="http://localhost:3000"

# SEO Insight Scrapers & AI
SERP_API_KEY="your_serpapi_key"
SCRAPERAPI_API_KEY="your_scraperapi_key"
BRIGHTDATA_API_KEY="your_brightdata_key"
GROQ_API_KEY="your_groq_key"
GOOGLE_GENERATIVE_AI_API_KEY="your_gemini_key"

# Optional Performance & Authority Keys
GOOGLE_PSI_API_KEY=""
OPEN_PAGERANK_API_KEY=""

# Optional Official Social Trend APIs (Cadence)
YOUTUBE_API_KEY=""
REDDIT_CLIENT_ID=""
REDDIT_CLIENT_SECRET=""
GOOGLE_TRENDS_API_KEY=""
```

### 3. Initialize Prisma SQLite Database & Seed Demo Data
```bash
npx prisma generate
npx prisma db push
npx tsx prisma/seed.ts
```

### 4. Start the Development Server
```bash
pnpm dev
```
- **SEO Insight Dashboard**: [http://localhost:3000/dashboard](http://localhost:3000/dashboard)
- **Cadence Social Media Manager**: [http://localhost:3000/social-media](http://localhost:3000/social-media) (demo login at `/social-media/login`: `demo@cadence.app` / `cadence123`)

---

## 🔄 Swapping Mock Providers for Real APIs (Cadence)

- **Trends (`lib/social/providers/trends.ts`)**: Implement the `TrendProvider` interface (`getTrends(query)`) using official APIs (e.g., YouTube Data API, Reddit API) and return your provider from `getTrendProvider()` when env keys are configured.
- **Analytics (`lib/social/providers/analytics.ts`)**: Implement the `AnalyticsProvider` interface (`getCreatorAnalytics(creatorId, days)`), or use the built-in **Import CSV** button on `/social-media/analytics` to load real exported metrics.

---

## 📂 Key Files to Know

- `lib/crawler/` — Multi-agent crawlers (`onpage.ts`, `performance.ts`, `technical.ts`, `authority.ts`, `index.ts`, `types.ts`)
- `lib/scraper.ts` & `lib/brightdata.ts` — SerpAPI 4-vector search & Bright Data Perplexity enrichment
- `lib/analysis.ts`, `lib/scoring.ts`, `lib/seo-schema.ts` — AI orchestration, deterministic enrichment, unified scoring, confidence score, and Zod schemas
- `app/dashboard/report/[id]/summary/` — Interactive report UI & `@media print` PDF export (`app/globals.css`)
- `prisma/schema.prisma` & `prisma/seed.ts` — Cadence SQLite schema & demo data seeder
- `app/social-media/` & `app/api/social/` — Cadence pages, NextAuth, and REST APIs

---

## 🗺️ Roadmap

- Official OAuth publishing integrations (Meta Graph API, YouTube Data API, LinkedIn Marketing API)
- AI caption & hashtag generator in Cadence wired to `GROQ_API_KEY`
- Team role permissions & client approval workflows
- PostgreSQL migration for multi-tenant cloud deployment
