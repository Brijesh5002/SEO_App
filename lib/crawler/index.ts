// lib/crawler/index.ts
// Central orchestrator that runs all 4 agents in parallel
import { resolveUrl, crawlOnPage, OnPageData } from "./onpage";
import { crawlPerformance, PerformanceData, ZERO_PERFORMANCE } from "./performance";
import { crawlTechnical, TechnicalData, ZERO_TECHNICAL } from "./technical";
import { crawlAuthority, AuthorityData, ZERO_AUTHORITY } from "./authority";
import { scrapeSerp, scrapeDomainMentions, scrapeCompetitorSerp, scrapeSiteIndex, SerpData } from "../scraper";
import { fetchBrightDataInsights, BrightDataInsights } from "../brightdata";

export interface FullCrawlResult {
  targetInput: string;
  resolvedUrl: string;
  timestamp: string;
  onpage: OnPageData;
  performance: PerformanceData;
  technical: TechnicalData;
  authority: AuthorityData;
  serp: SerpData;
  mentions: SerpData;
  competitorsSerp: SerpData;
  sitePages: SerpData;
  brightdata: BrightDataInsights;
}

/**
 * Execute all crawl agents concurrently (ScraperAPI, 4x SerpAPI vectors, Bright Data, PSI, Technical, Authority).
 */
export async function runFullCrawl(input: string): Promise<FullCrawlResult> {
  console.log(`[Crawler] Starting full agentic crawl for: "${input}"`);
  const startTime = Date.now();

  const resolvedUrl = await resolveUrl(input);
  console.log(`[Crawler] Resolved input "${input}" to URL: ${resolvedUrl}`);

  // Run all 9 agents in parallel with Promise.allSettled for maximum depth & resilience
  const [onpageRes, perfRes, techRes, authRes, serpRes, mentionsRes, compSerpRes, siteIdxRes, bdRes] = await Promise.allSettled([
    crawlOnPage(resolvedUrl),
    crawlPerformance(resolvedUrl),
    crawlTechnical(resolvedUrl),
    crawlAuthority(resolvedUrl),
    scrapeSerp(input),
    scrapeDomainMentions(resolvedUrl),
    scrapeCompetitorSerp(resolvedUrl),
    scrapeSiteIndex(resolvedUrl),
    fetchBrightDataInsights(input),
  ]);

  const onpage: OnPageData = onpageRes.status === "fulfilled" ? onpageRes.value : {
    url: resolvedUrl,
    resolvedUrl,
    httpStatus: 0,
    responseHeaders: {},
    scrapeStatus: "error",
    statusReason: onpageRes.reason instanceof Error ? onpageRes.reason.message : "On-page crawl promise rejected",
    fetchMethod: "direct",
    needsJsRendering: false,
    charCount: 0,
    title: input,
    metaDescription: null,
    h1: [],
    h2: [],
    h3: [],
    canonicalUrl: null,
    robotsMeta: null,
    ogTitle: null,
    ogDescription: null,
    ogImage: null,
    twitterCard: null,
    schemaTypes: [],
    wordCount: 0,
    internalLinks: 0,
    externalLinks: 0,
    imageCount: 0,
    imagesWithoutAlt: 0,
    lang: null,
    viewport: null,
    themeColor: null,
    isJsRendered: false,
    contentSnippet: "",
    keywordsInTitle: [],
    keywordsInMeta: [],
    keywordsInHeadings: [],
    keywordsInBody: [],
    socialLinks: [],
  };

  const performance = perfRes.status === "fulfilled" ? perfRes.value : ZERO_PERFORMANCE;
  const technical   = techRes.status === "fulfilled" ? techRes.value : ZERO_TECHNICAL;
  const authority   = authRes.status === "fulfilled" ? authRes.value : ZERO_AUTHORITY;
  const serp        = serpRes.status === "fulfilled"
    ? serpRes.value
    : { keyword: input, results: [], relatedKeywords: [], peopleAlsoAsk: [], status: "error" as const, statusReason: "SERP promise rejected" };
  const mentions    = mentionsRes.status === "fulfilled"
    ? mentionsRes.value
    : { keyword: input, results: [], relatedKeywords: [], peopleAlsoAsk: [], status: "error" as const, statusReason: "Mentions promise rejected" };
  const competitorsSerp = compSerpRes.status === "fulfilled"
    ? compSerpRes.value
    : { keyword: input, results: [], relatedKeywords: [], peopleAlsoAsk: [], status: "error" as const, statusReason: "Competitors SERP promise rejected" };
  const sitePages = siteIdxRes.status === "fulfilled"
    ? siteIdxRes.value
    : { keyword: input, results: [], relatedKeywords: [], peopleAlsoAsk: [], status: "error" as const, statusReason: "Site index SERP promise rejected" };
  const brightdata  = bdRes.status === "fulfilled"
    ? bdRes.value
    : { answerText: "", sources: [], status: "error" as const, statusReason: "Bright Data promise rejected" };

  // Merge technical structured data check with onpage schema check
  technical.hasStructuredData = onpage.schemaTypes.length > 0;

  const durationMs = Date.now() - startTime;
  console.log(`[Crawler] Full crawl completed in ${durationMs}ms for ${resolvedUrl}`);

  return {
    targetInput: input,
    resolvedUrl,
    timestamp: new Date().toISOString(),
    onpage,
    performance,
    technical,
    authority,
    serp,
    mentions,
    competitorsSerp,
    sitePages,
    brightdata,
  };
}

/**
 * Format FullCrawlResult into structured raw results for Groq AI analysis
 */
export function formatCrawlResultForAnalysis(crawl: FullCrawlResult) {
  const { onpage, performance, technical, authority, serp, mentions, competitorsSerp, sitePages, brightdata } = crawl;

  // ── Enrich content when the page is JS-rendered or has minimal body text ──
  // For sites like google.com the Cheerio static scrape returns near-zero body
  // text because all UI is client-side. We supplement with:
  //   • SERP snippets (DuckDuckGo organic results for the domain keyword)
  //   • H1/H2/H3 headings extracted from the crawl
  //   • Meta title + description
  //   • og:title + og:description
  // This gives the LLM enough signal to extract meaningful keywords.
  const isContentSparse = onpage.wordCount < 150 || onpage.isJsRendered;

  // Build an enriched content block from all available signals
  const enrichedContent = [
    onpage.title         ? `Page Title: ${onpage.title}` : null,
    onpage.metaDescription ? `Meta Description: ${onpage.metaDescription}` : null,
    onpage.ogTitle        ? `OG Title: ${onpage.ogTitle}` : null,
    onpage.ogDescription  ? `OG Description: ${onpage.ogDescription}` : null,
    onpage.h1.length      ? `H1 Headings: ${onpage.h1.join(" | ")}` : null,
    onpage.h2.length      ? `H2 Headings: ${onpage.h2.slice(0, 10).join(" | ")}` : null,
    onpage.h3.length      ? `H3 Headings: ${onpage.h3.slice(0, 10).join(" | ")}` : null,
    // If the page had real body content, include it
    (!isContentSparse && onpage.contentSnippet)
      ? `Page Body Snippet:\n${onpage.contentSnippet}`
      : null,
    // For sparse/JS-rendered pages, supplement with SERP descriptions & related keywords
    isContentSparse && serp.results.length > 0
      ? `\nSERP ORGANIC RESULTS for "${serp.keyword}" (use these snippets to infer keywords):\n${
          serp.results.slice(0, 10).map(r =>
            `${r.position}. ${r.title} — ${r.snippet}`
          ).join("\n")
        }`
      : null,
    serp.relatedKeywords?.length > 0
      ? `RELATED GOOGLE SEARCH KEYWORDS (SerpAPI): ${serp.relatedKeywords.join(", ")}`
      : null,
    serp.peopleAlsoAsk?.length > 0
      ? `PEOPLE ALSO ASK QUESTIONS (SerpAPI): ${serp.peopleAlsoAsk.join(" | ")}`
      : null,
    serp.knowledgeGraph?.description
      ? `KNOWLEDGE GRAPH (${serp.knowledgeGraph.title || serp.keyword}): ${serp.knowledgeGraph.description}`
      : null,
    mentions.results.length > 0
      ? `THIRD-PARTY WEB CITATIONS & MENTIONS (SerpAPI):\n${mentions.results.slice(0, 20).map((r) => `${r.position}. [${r.title}](${r.url}) — ${r.snippet}`).join("\n")}`
      : null,
    competitorsSerp.results.length > 0
      ? `COMPETITORS & ALTERNATIVES SERP (SerpAPI):\n${competitorsSerp.results.slice(0, 15).map((r) => `${r.position}. [${r.title}](${r.url}) — ${r.snippet}`).join("\n")}`
      : null,
    sitePages.results.length > 0
      ? `INDEXED SITE PAGES (site: SerpAPI):\n${sitePages.results.slice(0, 15).map((r) => `${r.position}. [${r.title}](${r.url}) — ${r.snippet}`).join("\n")}`
      : null,
    onpage.keywordsInBody?.length > 0
      ? `TOP ON-PAGE BODY KEYWORDS & BIGRAMS: ${onpage.keywordsInBody.join(", ")}`
      : null,
    brightdata.answerText
      ? `BRIGHT DATA PERPLEXITY WEB INTELLIGENCE:\n${brightdata.answerText.slice(0, 8000)}`
      : null,
  ].filter(Boolean).join("\n\n");

  return [
    {
      prompt: `Comprehensive SEO Audit for ${crawl.resolvedUrl}`,
      url: crawl.resolvedUrl,
      timestamp: crawl.timestamp,
      answer_text: `
SITE OVERVIEW:
URL: ${crawl.resolvedUrl}
HTTP Status: ${onpage.httpStatus}
Scrape Status: ${onpage.scrapeStatus} (${onpage.statusReason})
Title: ${onpage.title ?? "Missing"}
Meta Description: ${onpage.metaDescription ?? "Missing"}
Canonical URL: ${onpage.canonicalUrl ?? "Missing"}
Language: ${onpage.lang ?? "Not specified"}
Word Count: ${onpage.wordCount} words (${onpage.charCount} chars)${isContentSparse ? " (NOTE: low word count — page is blocked, login-walled, or JS-rendered; use SERP data and meta signals for keyword extraction)" : ""}
Image Count: ${onpage.imageCount} (Missing alt tags: ${onpage.imagesWithoutAlt})
Internal Links: ${onpage.internalLinks} | External Links: ${onpage.externalLinks}
JS-Rendered: ${onpage.isJsRendered ? "Yes" : "No"} (Headless Browser Needed: ${onpage.needsJsRendering ? "Yes" : "No"})

FETCH & API STATUS DIAGNOSTICS:
On-Page Scrape (${onpage.fetchMethod}): ${onpage.scrapeStatus} — ${onpage.statusReason}
Technical Crawl: ${technical.status} — ${technical.statusReason}
PageSpeed Insights: ${performance.status} — ${performance.statusReason}
Domain Authority (Open PageRank): ${authority.status}${authority.isEstimated ? " (estimated)" : ""} — ${authority.statusReason}
Organic SERP Scraper (SerpAPI): ${serp.status} — ${serp.statusReason}
Bright Data Perplexity Research: ${brightdata.status} — ${brightdata.statusReason}

HEADINGS STRUCTURE:
H1 Tags: ${onpage.h1.join(" | ") || "None"}
H2 Tags: ${onpage.h2.slice(0, 8).join(" | ") || "None"}
H3 Tags: ${onpage.h3.slice(0, 8).join(" | ") || "None"}

TECHNICAL & INFRASTRUCTURE SEO:
HTTPS Enforced: ${technical.isHttps ? "Yes" : "No"}
SSL Valid: ${technical.sslValid ? "Yes" : "No"} (Days remaining: ${technical.sslDaysRemaining ?? "N/A"})
Robots.txt Present: ${technical.hasRobotsTxt ? "Yes" : "No"} (Disallows All: ${technical.robotsDisallowsAll ? "YES - CRITICAL ISSUE" : "No"})
Sitemap Present: ${technical.hasSitemap ? "Yes" : "No"} (Discovered URLs: ${technical.sitemapUrlCount})
Response Code: ${technical.responseCode}
Redirect Chain: ${technical.redirectChain.join(" -> ") || "Direct (None)"}
Schema.org Types: ${onpage.schemaTypes.join(", ") || "None detected"}
Hreflang Tags: ${technical.hasHreflang ? "Present" : "None"}

PERFORMANCE & CORE WEB VITALS (LIGHTHOUSE / PAGESPEED):
Mobile Performance Score: ${performance.mobile.score}/100
Mobile LCP (Largest Contentful Paint): ${performance.mobile.lcp_ms}ms
Mobile CLS (Cumulative Layout Shift): ${performance.mobile.cls}
Mobile TTFB (Time to First Byte): ${performance.mobile.ttfb_ms}ms
Desktop Performance Score: ${performance.desktop.score}/100
Desktop LCP: ${performance.desktop.lcp_ms}ms
Performance Opportunities: ${performance.opportunities.join("; ") || "None identified"}

DOMAIN AUTHORITY & LINK PROFILE:
Open PageRank Score: ${authority.pageRank}/10 (Decimal: ${authority.pageRankDecimal})
Domain Indexed in PageRank: ${authority.domainPresence ? "Yes" : "No"}

LIVE ORGANIC SERP RANKINGS (Target: "${serp.keyword}"):
${serp.results.map((r) => `${r.position}. [${r.title}](${r.url}) - ${r.snippet}`).join("\n") || "No SERP data available"}

CONTENT & KEYWORD SIGNALS (use ALL of the following for keyword extraction):
${enrichedContent}
      `.trim(),
      sources: [
        {
          title: onpage.title ?? crawl.resolvedUrl,
          url: crawl.resolvedUrl,
          description: onpage.metaDescription ?? `Target audited site: ${crawl.resolvedUrl}`,
        },
        ...(technical.hasSitemap ? [{
          title: `Sitemap (${crawl.resolvedUrl})`,
          url: `${new URL(crawl.resolvedUrl).origin}/sitemap.xml`,
          description: `Discovered ${technical.sitemapUrlCount} pages in XML sitemap`,
        }] : []),
        ...(technical.hasRobotsTxt ? [{
          title: `Robots.txt (${crawl.resolvedUrl})`,
          url: `${new URL(crawl.resolvedUrl).origin}/robots.txt`,
          description: `Crawl rules for ${crawl.resolvedUrl}`,
        }] : []),
        ...serp.results.slice(0, 20).map((r) => ({
          title: r.title,
          url: r.url,
          description: r.snippet
        })),
        ...mentions.results.slice(0, 20).map((r) => ({
          title: r.title,
          url: r.url,
          description: r.snippet
        })),
        ...competitorsSerp.results.slice(0, 10).map((r) => ({
          title: r.title,
          url: r.url,
          description: r.snippet,
        })),
        ...sitePages.results.slice(0, 10).map((r) => ({
          title: r.title,
          url: r.url,
          description: r.snippet,
        })),
        ...brightdata.sources.slice(0, 15).map((s) => ({
          title: s.title,
          url: s.url,
          description: s.description,
        }))
      ],
    },
  ];
}
