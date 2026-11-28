// lib/analysis.ts
// AI analysis using Groq — replaces Gemini for better free-tier performance
// Groq Free Tier: 14,400 req/day, high RPM, extremely fast
import Groq from "groq-sdk";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText } from "ai";
import { buildAnalysisPrompt, systemPrompt } from "@/prompts/gpt";
import { seoReportSchema } from "@/lib/seo-schema";
import { computeUnifiedSeoScores, computeConfidenceScore } from "@/lib/scoring";
import {
  getJobById,
  saveAnalysisPrompt,
  saveSeoReport,
  completeJob,
  failJob,
} from "@/lib/db";

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

const googleAI = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
});

// ─── Rate / Concurrency Limiter ──────────────────────────────────────────────
// Only 1 analysis runs at a time to avoid hammering the free-tier RPM limit.
let _analysisRunning = false;
const _analysisQueue: Array<() => void> = [];

function acquireLock(): Promise<void> {
  return new Promise((resolve) => {
    if (!_analysisRunning) {
      _analysisRunning = true;
      resolve();
    } else {
      _analysisQueue.push(resolve);
    }
  });
}

function releaseLock(): void {
  const next = _analysisQueue.shift();
  if (next) {
    next(); // hand lock to next waiter immediately
  } else {
    _analysisRunning = false;
  }
}

// ─── Token Budget Helper ─────────────────────────────────────────────────────
// Bright Data returns large answer_text blobs. We truncate aggressively to
// stay within Groq's token limits and minimize latency.
const MAX_ANSWER_CHARS = 32_000;  // per item — expanded for vast multi-vector crawl & SERP data
const MAX_SOURCES      = 60;      // max sources kept per item
const MAX_SOURCE_DESC  = 400;     // chars per source description

interface RawScrapingItem {
  prompt?: string;
  answer_text?: string;
  sources?: Array<{ title?: string; url?: string; description?: string }>;
  timestamp?: string;
  url?: string;
  [key: string]: unknown;
}

function trimScrapingData(raw: unknown[]): RawScrapingItem[] {
  return raw.map((item) => {
    const it = item as RawScrapingItem;
    return {
      prompt:      it.prompt      ?? "",
      answer_text: (it.answer_text ?? "").slice(0, MAX_ANSWER_CHARS),
      sources:     (it.sources    ?? [])
        .slice(0, MAX_SOURCES)
        .map((s) => ({
          title:       s.title ?? "",
          url:         s.url   ?? "",
          description: (s.description ?? "").slice(0, MAX_SOURCE_DESC),
        })),
      timestamp: it.timestamp ?? "",
      url:       it.url       ?? "",
    };
  });
}

// ─── Main Export ─────────────────────────────────────────────────────────────

import { FullCrawlResult } from "@/lib/crawler";

/**
 * Recursively sanitize AI-generated strings to strip raw LaTeX/math dollar signs
 * (e.g. "$7/10$" -> "7/10", "$0/100$" -> "0/100") and "Oms" typos -> "0ms".
 */
function sanitizeReportStrings<T>(node: T): T {
  if (typeof node === "string") {
    return node
      .replace(/\$([0-9]+(?:\.[0-9]+)?\s*(?:\/\s*[0-9]+|%|ms|s)?)\$/g, "$1")
      .replace(/\bOms\b/g, "0ms") as unknown as T;
  }
  if (Array.isArray(node)) {
    return node.map(sanitizeReportStrings) as unknown as T;
  }
  if (node && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] = sanitizeReportStrings(v);
    }
    return out as T;
  }
  return node;
}

function extractHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function classifySourceUrl(domain: string): string {
  if (/wikipedia\.org|britannica\.com|edu$|gov$/i.test(domain)) return "educational_citations";
  if (/reddit\.com|quora\.com|stackoverflow\.com|news\.ycombinator\.com|discord\.com/i.test(domain)) return "community_mentions";
  if (/linkedin\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|youtube\.com|tiktok\.com/i.test(domain)) return "social_shares";
  if (/forbes\.com|techcrunch\.com|bloomberg\.com|reuters\.com|bbc\.|cnn\.|nytimes\.com|theverge\.com|wired\.com/i.test(domain)) return "press_coverage";
  if (/g2\.com|capterra\.com|trustpilot\.com|crunchbase\.com|glassdoor\.com|github\.com/i.test(domain)) return "directory_listings";
  return "direct_mentions";
}

function deriveEntityName(resolvedUrl: string, targetInput: string): string {
  const host = extractHostname(resolvedUrl);
  if (host) {
    // e.g. "google.com" -> "Google", "wix.com" -> "Wix"
    const parts = host.split(".");
    const main = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
    if (main) {
      return main.charAt(0).toUpperCase() + main.slice(1);
    }
  }
  const clean = targetInput.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0].trim();
  if (clean) {
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }
  return "Website";
}

/**
 * Deterministically enrich keywords, inventory (sources & unique domains),
 * and backlink citations from SerpAPI + on-page crawl so large/protected
 * domains never end up with empty 0-count sections when SerpAPI succeeded.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function enrichFromCrawl(seoReport: any, crawlResult: FullCrawlResult) {
  const allSerpUrls = [
    ...crawlResult.serp.results.map((r) => ({ ...r, origin: "serp" })),
    ...crawlResult.mentions.results.map((r) => ({ ...r, origin: "mentions" })),
    ...(crawlResult.competitorsSerp?.results || []).map((r) => ({ ...r, origin: "competitors" })),
    ...(crawlResult.sitePages?.results || []).map((r) => ({ ...r, origin: "site_pages" })),
    ...(crawlResult.brightdata?.sources || []).map((s, idx) => ({
      position: idx + 1,
      title: s.title,
      url: s.url,
      snippet: s.description,
      origin: "brightdata",
    })),
  ];

  // 1. Enrich unique_domains & total_sources
  seoReport.inventory = seoReport.inventory || {};
  const existingDomains: string[] = Array.isArray(seoReport.inventory.unique_domains)
    ? seoReport.inventory.unique_domains
    : [];
  const discoveredDomains = allSerpUrls
    .map((r) => extractHostname(r.url))
    .filter(Boolean);
  const targetDomain = extractHostname(crawlResult.resolvedUrl);
  const uniqueDomains = Array.from(
    new Set([
      ...existingDomains,
      ...(targetDomain ? [targetDomain] : []),
      ...discoveredDomains,
    ])
  );
  seoReport.inventory.unique_domains = uniqueDomains;

  const uniqueUrls = Array.from(
    new Set([crawlResult.resolvedUrl, ...allSerpUrls.map((r) => r.url)])
  );
  if (!seoReport.inventory.total_sources || seoReport.inventory.total_sources < uniqueUrls.length) {
    seoReport.inventory.total_sources = uniqueUrls.length;
  }

  // 2. Enrich inventory.source_types if empty
  const existingSourceTypes = seoReport.inventory.source_types || {};
  const hasAnySourceType = Object.values(existingSourceTypes).some(
    (arr) => Array.isArray(arr) && arr.length > 0
  );
  if (!hasAnySourceType && allSerpUrls.length > 0) {
    const grouped: Record<string, Array<{ title: string; url: string }>> = {};
    for (const item of allSerpUrls) {
      const dom = extractHostname(item.url);
      const bucket = dom === targetDomain ? "official_sources" : classifySourceUrl(dom);
      grouped[bucket] = grouped[bucket] || [];
      grouped[bucket].push({ title: item.title, url: item.url });
    }
    seoReport.inventory.source_types = grouped;
  }

  // Keep meta.entity_name, entity_type & data_sources_count aligned
  seoReport.meta = seoReport.meta || {};
  const rawEntityName = String(seoReport.meta.entity_name ?? "").trim();
  if (!rawEntityName || /^(unknown entity|unknown|n\/a|none|null|undefined)$/i.test(rawEntityName)) {
    seoReport.meta.entity_name = deriveEntityName(crawlResult.resolvedUrl, crawlResult.targetInput);
  }
  if (!seoReport.meta.entity_type || seoReport.meta.entity_type === "unknown") {
    seoReport.meta.entity_type = "website";
  }
  if (!seoReport.meta.data_sources_count || seoReport.meta.data_sources_count < seoReport.inventory.total_sources) {
    seoReport.meta.data_sources_count = seoReport.inventory.total_sources;
  }

  // 3. Enrich keywords up to 60 high-signal keywords from all 3 scrapers & 4 SerpAPI vectors
  seoReport.keywords = seoReport.keywords || {};
  const existingKws: Array<{ keyword: string; intent?: string; evidence?: unknown[] }> =
    Array.isArray(seoReport.keywords.content_keywords) ? seoReport.keywords.content_keywords : [];
  if (existingKws.length < 50) {
    const seen = new Set(existingKws.map((k) => String(k.keyword || "").toLowerCase().trim()));
    const stopPhrases = new Set(["home", "login", "sign in", "welcome", "official site", "untitled"]);

    // Extract multi-word phrases from SERP organic titles & site sub-pages
    const serpTitlePhrases = allSerpUrls
      .flatMap((r) => r.title.split(/[|\-–—·:]+/))
      .map((s) => s.trim())
      .filter((s) => s.length >= 4 && s.length <= 45 && !stopPhrases.has(s.toLowerCase()));

    const allRelated = [
      ...crawlResult.serp.relatedKeywords,
      ...(crawlResult.competitorsSerp?.relatedKeywords || []),
      ...(crawlResult.sitePages?.relatedKeywords || []),
    ];
    const allPaa = [
      ...crawlResult.serp.peopleAlsoAsk,
      ...(crawlResult.competitorsSerp?.peopleAlsoAsk || []),
    ];

    const fallbackCandidates: Array<{ kw: string; intent: string; url: string; quote: string }> = [
      ...allRelated.map((kw) => ({
        kw,
        intent: /buy|pricing|login|sign|download|app|account/i.test(kw) ? "transactional" : "informational",
        url: crawlResult.serp.results[0]?.url || crawlResult.resolvedUrl,
        quote: `Google Related Search for ${crawlResult.targetInput}`,
      })),
      ...allPaa.map((q) => ({
        kw: q,
        intent: "informational",
        url: crawlResult.serp.results[0]?.url || crawlResult.resolvedUrl,
        quote: `People Also Ask on Google SERP`,
      })),
      ...(crawlResult.onpage.keywordsInBody || []).map((kw) => ({
        kw,
        intent: "informational",
        url: crawlResult.resolvedUrl,
        quote: `High-frequency on-page body keyword`,
      })),
      ...serpTitlePhrases.map((phrase) => ({
        kw: phrase,
        intent: /review|best|vs|compare|alternative/i.test(phrase) ? "commercial" : "navigational",
        url: crawlResult.serp.results[0]?.url || crawlResult.resolvedUrl,
        quote: `Extracted from live Google SERP / site index title`,
      })),
      ...(crawlResult.onpage.keywordsInHeadings || []).map((kw) => ({
        kw,
        intent: "informational",
        url: crawlResult.resolvedUrl,
        quote: `On-page heading keyword`,
      })),
      ...crawlResult.onpage.keywordsInTitle.map((kw) => ({
        kw,
        intent: "navigational",
        url: crawlResult.resolvedUrl,
        quote: crawlResult.onpage.title || crawlResult.resolvedUrl,
      })),
      ...crawlResult.onpage.keywordsInMeta.map((kw) => ({
        kw,
        intent: "informational",
        url: crawlResult.resolvedUrl,
        quote: crawlResult.onpage.metaDescription || crawlResult.resolvedUrl,
      })),
    ];

    for (const c of fallbackCandidates) {
      if (existingKws.length >= 60) break;
      const key = c.kw.toLowerCase().trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      existingKws.push({
        keyword: c.kw,
        intent: c.intent,
        evidence: [{ url: c.url, quote: c.quote, relevance_score: 0.8 }],
      });
    }
    seoReport.keywords.content_keywords = existingKws;
  }

  const existingThemes = Array.isArray(seoReport.keywords.keyword_themes) ? seoReport.keywords.keyword_themes : [];
  if (existingThemes.length < 5 && seoReport.keywords.content_keywords.length > 0) {
    const allKws = seoReport.keywords.content_keywords.map((k: { keyword: string }) => k.keyword);
    const themes = [...existingThemes];
    const themeDefs = [
      { name: `${crawlResult.targetInput} Core Search & Brand Discovery`, slice: [0, 10] },
      { name: "Related Searches & User Questions", slice: [10, 20] },
      { name: "On-Page Topics & Content Signals", slice: [20, 30] },
      { name: "Indexed Sub-Pages & Product Offerings", slice: [30, 40] },
      { name: "Competitive & Commercial Comparison Terms", slice: [40, 50] },
    ];
    for (const td of themeDefs) {
      if (themes.length >= 5) break;
      const chunk = allKws.slice(td.slice[0], td.slice[1]);
      if (chunk.length > 0 && !themes.some((t: { theme?: string }) => t.theme === td.name)) {
        themes.push({
          theme: td.name,
          keywords: chunk,
          evidence: [{ url: crawlResult.resolvedUrl, quote: "Derived from SerpAPI, ScraperAPI & Bright Data", relevance_score: 0.85 }],
        });
      }
    }
    seoReport.keywords.keyword_themes = themes;
  }

  // 4. Enrich social_presence.platforms from on-page social links + SerpAPI social URLs
  seoReport.social_presence = seoReport.social_presence || {};
  const existingPlatforms: Array<{ platform: string; url?: string | null; evidence?: unknown[] }> =
    Array.isArray(seoReport.social_presence.platforms) ? seoReport.social_presence.platforms : [];
  const seenPlatforms = new Set(existingPlatforms.map((p) => String(p.platform || "").toLowerCase()));

  const socialPatterns: Array<{ platform: string; pattern: RegExp }> = [
    { platform: "YouTube", pattern: /(?:^|\.)youtube\.com|youtu\.be/i },
    { platform: "LinkedIn", pattern: /(?:^|\.)linkedin\.com/i },
    { platform: "X (Twitter)", pattern: /(?:^|\.)(?:twitter\.com|x\.com)/i },
    { platform: "Instagram", pattern: /(?:^|\.)instagram\.com/i },
    { platform: "Facebook", pattern: /(?:^|\.)facebook\.com/i },
    { platform: "GitHub", pattern: /(?:^|\.)github\.com/i },
    { platform: "TikTok", pattern: /(?:^|\.)tiktok\.com/i },
    { platform: "Reddit", pattern: /(?:^|\.)reddit\.com/i },
  ];

  for (const s of crawlResult.onpage.socialLinks || []) {
    const key = s.platform.toLowerCase();
    if (!seenPlatforms.has(key)) {
      seenPlatforms.add(key);
      existingPlatforms.push({
        platform: s.platform,
        url: s.url,
        evidence: [{ url: crawlResult.resolvedUrl, quote: `Official ${s.platform} profile linked on site`, relevance_score: 0.9 }],
      });
    }
  }

  for (const item of allSerpUrls) {
    const dom = extractHostname(item.url);
    for (const { platform, pattern } of socialPatterns) {
      const key = platform.toLowerCase();
      if (pattern.test(dom) && !seenPlatforms.has(key)) {
        seenPlatforms.add(key);
        existingPlatforms.push({
          platform,
          url: item.url,
          evidence: [{ url: item.url, quote: item.title, relevance_score: 0.85 }],
        });
      }
    }
  }
  seoReport.social_presence.platforms = existingPlatforms;

  // 5. Enrich backlink_analysis.backlink_sources up to 30 citations
  seoReport.backlink_analysis = seoReport.backlink_analysis || {};
  const existingBacklinks = Array.isArray(seoReport.backlink_analysis.backlink_sources)
    ? seoReport.backlink_analysis.backlink_sources
    : [];
  const citationCandidates = [
    ...crawlResult.mentions.results,
    ...(crawlResult.competitorsSerp?.results || []),
    ...(crawlResult.brightdata?.sources || []).map((s, i) => ({
      position: i + 1,
      title: s.title,
      url: s.url,
      snippet: s.description,
    })),
  ];
  if (existingBacklinks.length < 15 && citationCandidates.length > 0) {
    const seenUrls = new Set(existingBacklinks.map((b: { url?: string }) => String(b.url || "")));
    const mapped = citationCandidates
      .filter((r) => {
        const dom = extractHostname(r.url);
        return dom && dom !== targetDomain && !seenUrls.has(r.url);
      })
      .slice(0, 30 - existingBacklinks.length)
      .map((r) => {
        seenUrls.add(r.url);
        const dom = extractHostname(r.url);
        return {
          source_type: classifySourceUrl(dom),
          domain: dom,
          url: r.url,
          title: r.title,
          description: r.snippet || null,
          link_type: "unknown",
          evidence: [{ url: r.url, quote: r.snippet || r.title, relevance_score: 0.85 }],
        };
      });
    seoReport.backlink_analysis.backlink_sources = [...existingBacklinks, ...mapped];
    if (!seoReport.backlink_analysis.referring_domains) {
      seoReport.backlink_analysis.referring_domains = new Set(
        seoReport.backlink_analysis.backlink_sources.map((m: { domain: string }) => m.domain)
      ).size;
    }
    if (!seoReport.backlink_analysis.total_backlinks) {
      seoReport.backlink_analysis.total_backlinks = seoReport.backlink_analysis.backlink_sources.length;
    }
  }

  // 6. Enrich competitors if AI returned fewer than 5
  const existingComps: Array<{ name?: string | null; domain: string; strength_score: number }> =
    Array.isArray(seoReport.competitors) ? seoReport.competitors : [];
  if (existingComps.length < 5) {
    const seenCompDomains = new Set([
      targetDomain,
      ...existingComps.map((c) => c.domain.replace(/^www\./, "").toLowerCase()),
    ]);
    const compCandidates = [
      ...(crawlResult.competitorsSerp?.results || []),
      ...crawlResult.serp.results,
    ];
    const enrichedComps = [...existingComps];
    for (const r of compCandidates) {
      if (enrichedComps.length >= 8) break;
      const dom = extractHostname(r.url).toLowerCase();
      if (!dom || seenCompDomains.has(dom)) continue;
      seenCompDomains.add(dom);
      enrichedComps.push({
        name: dom.split(".")[0].charAt(0).toUpperCase() + dom.split(".")[0].slice(1),
        domain: dom,
        strength_score: Math.max(4, Math.min(9.5, Number((9.2 - (r.position || 5) * 0.35).toFixed(1)))),
        overlap_keywords: crawlResult.serp.relatedKeywords.slice(0, 3),
        unique_advantages: [r.title],
        relationship: "competitor",
        evidence: [{ url: r.url, quote: r.snippet || r.title, relevance_score: 0.8 }],
      } as typeof enrichedComps[0]);
    }
    seoReport.competitors = enrichedComps;
  }
}

/**
 * Run Groq analysis on the raw scraping results for a given job.
 * Serialises via a concurrency lock so at most 1 call hits the API at a time.
 */
export async function runAnalysis(jobId: string, crawlResult?: FullCrawlResult): Promise<void> {
  console.log(`[Analysis] Queued job: ${jobId}`);

  await acquireLock();

  try {
    console.log(`[Analysis] Starting AI analysis for job: ${jobId} (Groq)`);

    const job = await getJobById(jobId);
    if (!job) {
      console.error(`[Analysis] No job found for ID: ${jobId}`);
      return;
    }
    if (!job.results || job.results.length === 0) {
      await failJob(jobId, "No scraping results available for analysis");
      return;
    }

    // Trim data to reduce token spend
    const trimmed  = trimScrapingData(job.results);
    const prompt   = buildAnalysisPrompt(trimmed as Parameters<typeof buildAnalysisPrompt>[0]);

    // Save prompt for debugging
    await saveAnalysisPrompt(jobId, prompt);

    console.log(`[Analysis] Sending to AI Engine (${prompt.length} chars) for job: ${jobId}`);

    let content: string | null | undefined = null;
    let lastError: Error | null = null;

    // 1. Dynamic Groq Model Discovery
    let activeGroqModels: string[] = [
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
      "llama3-70b-8192",
      "gemma2-9b-it",
    ];

    try {
      const modelsList = await groq.models.list();
      if (modelsList && Array.isArray(modelsList.data) && modelsList.data.length > 0) {
        const fetched = modelsList.data
          .map((m) => m.id)
          .filter((id) => !id.includes("whisper") && !id.includes("decommissioned"));
        if (fetched.length > 0) {
          activeGroqModels = fetched;
          console.log(`[Analysis] Discovered ${fetched.length} active Groq models:`, fetched);
        }
      }
    } catch {
      console.warn("[Analysis] Dynamic Groq model listing failed, using default candidate list");
    }

    // 2. Try Groq Models
    for (const modelName of activeGroqModels) {
      try {
        console.log(`[Analysis] Attempting Groq model: ${modelName}`);
        const chatCompletion = await groq.chat.completions.create({
          messages: [
            { role: "system", content: systemPrompt() },
            { role: "user", content: prompt },
          ],
          model: modelName,
          response_format: { type: "json_object" },
          temperature: 0.1,
          max_tokens: 4000,
        });

        content = chatCompletion.choices[0]?.message?.content;
        if (content) {
          console.log(`[Analysis] Successfully generated report using Groq model: ${modelName}`);
          break;
        }
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        console.warn(`[Analysis] Groq model ${modelName} failed:`, lastError.message);
      }
    }

    // 3. Fallback to Google Gemini if Groq fails
    if (!content && process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      try {
        console.log("[Analysis] Groq unavailable — falling back to Google Gemini...");
        const geminiResult = await generateText({
          model: googleAI("gemini-1.5-flash"),
          system: systemPrompt(),
          prompt: prompt,
        });
        content = geminiResult.text;
        if (content) {
          // Clean JSON markdown codeblocks if wrapped
          content = content.replace(/^```json\s*/i, "").replace(/\s*```$/i, "").trim();
          console.log("[Analysis] Successfully generated report using Google Gemini ✓");
        }
      } catch (geminiErr) {
        console.error("[Analysis] Google Gemini fallback failed:", geminiErr);
      }
    }

    if (!content) {
      throw lastError || new Error("All AI engines (Groq & Gemini) failed to return content");
    }

    let seoReport;
    try {
      seoReport = JSON.parse(content);
    } catch {
      console.error("[Analysis] Failed to parse Groq JSON response:", content);
      throw new Error("Groq returned invalid JSON");
    }

    // Inject exact crawl metrics & fetch diagnostics if present
    if (crawlResult) {
      seoReport.performance = {
        mobile_score: crawlResult.performance.mobile.score,
        desktop_score: crawlResult.performance.desktop.score,
        lcp_ms: crawlResult.performance.mobile.lcp_ms,
        cls: crawlResult.performance.mobile.cls,
        ttfb_ms: crawlResult.performance.mobile.ttfb_ms,
        fcp_ms: crawlResult.performance.mobile.fcp_ms,
        speed_index_ms: crawlResult.performance.mobile.speed_index_ms,
        opportunities: crawlResult.performance.opportunities,
        is_estimated: crawlResult.performance.isEstimated,
        status_reason: crawlResult.performance.statusReason,
      };

      seoReport.technical = {
        is_https: crawlResult.technical.isHttps,
        ssl_valid: crawlResult.technical.sslValid,
        ssl_days_remaining: crawlResult.technical.sslDaysRemaining,
        has_robots_txt: crawlResult.technical.hasRobotsTxt,
        robots_disallows_all: crawlResult.technical.robotsDisallowsAll,
        has_sitemap: crawlResult.technical.hasSitemap,
        sitemap_url_count: crawlResult.technical.sitemapUrlCount,
        response_code: crawlResult.technical.responseCode,
        page_size_bytes: crawlResult.technical.pageSize_bytes,
        has_hreflang: crawlResult.technical.hasHreflang,
        has_structured_data: crawlResult.technical.hasStructuredData,
      };

      seoReport.diagnostics = {
        scrape_status: crawlResult.onpage.scrapeStatus,
        scrape_reason: crawlResult.onpage.statusReason,
        http_status: crawlResult.onpage.httpStatus,
        final_url: crawlResult.onpage.resolvedUrl,
        word_count: crawlResult.onpage.wordCount,
        char_count: crawlResult.onpage.charCount,
        needs_js_rendering: crawlResult.onpage.needsJsRendering,
        source_statuses: {
          onpage: {
            status: crawlResult.onpage.scrapeStatus,
            reason: crawlResult.onpage.statusReason,
          },
          performance: {
            status: crawlResult.performance.status,
            reason: crawlResult.performance.statusReason,
          },
          technical: {
            status: crawlResult.technical.status,
            reason: crawlResult.technical.statusReason,
          },
          authority: {
            status: crawlResult.authority.status,
            reason: crawlResult.authority.statusReason,
            is_estimated: crawlResult.authority.isEstimated,
          },
          serp: {
            status: crawlResult.serp.status,
            reason: crawlResult.serp.statusReason,
          },
          brightdata: {
            status: crawlResult.brightdata.status,
            reason: crawlResult.brightdata.statusReason,
          },
        },
      };

      // Deterministically enrich keywords, sources, unique domains & backlink citations from SerpAPI
      enrichFromCrawl(seoReport, crawlResult);

      // Reconcile overall_score, confidence_score & summary lists using the single unified scoring engine
      seoReport.summary = seoReport.summary || {};
      const unified = computeUnifiedSeoScores(seoReport);
      seoReport.summary.overall_score = unified.overallScore;
      seoReport.meta = seoReport.meta || {};
      seoReport.meta.confidence_score = computeConfidenceScore(seoReport);

      const perfMissing = crawlResult.performance.status !== "ok" || crawlResult.performance.mobile.score === 0;
      const scrapeBlocked = crawlResult.onpage.scrapeStatus === "blocked_or_restricted";
      const scrapePartial = crawlResult.onpage.scrapeStatus === "partial_content";

      if (scrapeBlocked || perfMissing) {
        const issues: string[] = Array.isArray(seoReport.summary.critical_issues) ? seoReport.summary.critical_issues : [];
        if (scrapeBlocked && !issues.some((i) => /blocked|login|restricted|interstitial/i.test(i))) {
          issues.unshift(`Automated crawl was restricted (${crawlResult.onpage.statusReason}); content & keyword audit supplemented via SerpAPI.`);
        } else if (scrapePartial && !issues.some((i) => /partial|js-rendered|minimal/i.test(i))) {
          issues.unshift(`Partial static HTML extracted (${crawlResult.onpage.wordCount} words); content & keyword audit supplemented via SerpAPI.`);
        }
        if (perfMissing && !issues.some((i) => /pagespeed|core web vitals|lighthouse/i.test(i))) {
          issues.push(`Core Web Vitals unavailable (${crawlResult.performance.status}: ${crawlResult.performance.statusReason}).`);
        }
        seoReport.summary.critical_issues = issues;

        // Remove contradictory "Excellent" / "High Score" claims in key_strengths when major sections failed
        if (Array.isArray(seoReport.summary.key_strengths)) {
          seoReport.summary.key_strengths = seoReport.summary.key_strengths.filter(
            (s: string) => !/\b(high score|excellent overall|perfect score|all checks passed)\b/i.test(s)
          );
        }
      }
    }

    seoReport = sanitizeReportStrings(seoReport);

    console.log(`[Analysis] Report generated: ${seoReport.meta?.entity_name || "Unknown"}`);

    const validated = seoReportSchema.parse(seoReport);
    await saveSeoReport(jobId, validated);
    await completeJob(jobId);

    console.log(`[Analysis] Job ${jobId} completed ✓`);
  } catch (error) {
    console.error(`[Analysis] Error for job ${jobId}:`, error);
    await failJob(
      jobId,
      error instanceof Error ? error.message : "Unknown analysis error"
    );
  } finally {
    releaseLock();
  }
}
