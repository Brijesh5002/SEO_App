// lib/crawler/onpage.ts
// Agent 1: On-Page SEO Crawler — uses cheerio to parse real HTML
// No Chromium needed — cheerio handles 95% of sites via server-rendered HTML
import * as cheerio from "cheerio";

export type ScrapeStatus = "ok" | "blocked_or_restricted" | "partial_content" | "error";

export interface OnPageData {
  url: string;
  resolvedUrl: string;
  httpStatus: number;
  responseHeaders: Record<string, string>;
  scrapeStatus: ScrapeStatus;
  statusReason: string;
  fetchMethod: "direct" | "scraperapi" | "scraperapi_rendered";
  needsJsRendering: boolean;
  charCount: number;
  title: string | null;
  metaDescription: string | null;
  h1: string[];
  h2: string[];
  h3: string[];
  canonicalUrl: string | null;
  robotsMeta: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  twitterCard: string | null;
  schemaTypes: string[];
  wordCount: number;
  internalLinks: number;
  externalLinks: number;
  imageCount: number;
  imagesWithoutAlt: number;
  lang: string | null;
  viewport: string | null;
  themeColor: string | null;
  isJsRendered: boolean;
  contentSnippet: string; // First 6000 chars of body text for AI
  keywordsInTitle: string[];
  keywordsInMeta: string[];
  keywordsInHeadings: string[];
  keywordsInBody: string[];
  socialLinks: Array<{ platform: string; url: string }>;
}

const ZERO_ONPAGE: OnPageData = {
  url: "",
  resolvedUrl: "",
  httpStatus: 0,
  responseHeaders: {},
  scrapeStatus: "error",
  statusReason: "Request failed before receiving a response",
  fetchMethod: "direct",
  needsJsRendering: false,
  charCount: 0,
  title: null,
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

/**
 * Resolve a brand name or URL to a real https URL
 */
export async function resolveUrl(input: string): Promise<string> {
  const cleaned = input.trim();

  // Already a full URL
  if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
    return cleaned;
  }

  // Looks like a domain (has a dot but no spaces)
  if (cleaned.includes(".") && !cleaned.includes(" ")) {
    return `https://${cleaned}`;
  }

  // Brand name — try https://{brand}.com
  const slug = cleaned.toLowerCase().replace(/\s+/g, "");
  const candidate = `https://${slug}.com`;
  try {
    const res = await fetch(candidate, { method: "HEAD", signal: AbortSignal.timeout(5000) });
    if (res.ok || res.status === 405) return candidate;
  } catch {
    // Try www
    try {
      const www = `https://www.${slug}.com`;
      const res = await fetch(www, { method: "HEAD", signal: AbortSignal.timeout(5000) });
      if (res.ok) return www;
    } catch {}
  }

  return candidate; // Return best guess even if HEAD failed
}

const STOP_WORDS = new Set([
  "the","and","for","are","but","not","you","all","can","has","had","was","have","with","this","that","from","they","will","your","what","when","been","were","their","there","which","about","would","could","into","than","then","them","more","also","only","other","such","some","most","very","just","like","over","even","make","made","many","well","back","much","where","after","here","both","each","those","these","being","under","while","using","use","used","get","got","how","why","who","our","out","any","new","one","two","see","may","way","now","off","per","via"
]);

function extractKeywordsFromText(text: string): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .split(/[\s,|·–—\-]+/)
    .map((w) => w.replace(/[^a-z0-9]/g, ""))
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
    .slice(0, 40);
}

/**
 * Extract top-frequency unigrams and 2-word bigrams from full body text.
 */
function extractBodyKeywords(bodyText: string): string[] {
  if (!bodyText) return [];
  const tokens = bodyText
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && w.length < 24 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));

  const counts = new Map<string, number>();
  for (let i = 0; i < tokens.length; i++) {
    const w1 = tokens[i];
    counts.set(w1, (counts.get(w1) || 0) + 1);
    if (i + 1 < tokens.length) {
      const w2 = tokens[i + 1];
      const bigram = `${w1} ${w2}`;
      counts.set(bigram, (counts.get(bigram) || 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 35)
    .map(([kw]) => kw);
}

const BLOCK_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /log in to facebook|you must log in to continue|facebook\.com\/login/i, reason: "Login wall detected (Facebook authentication required)" },
  { pattern: /attention required!\s*\|\s*cloudflare|cf-browser-verification|checking your browser before accessing/i, reason: "Cloudflare anti-bot challenge detected" },
  { pattern: /captcha|verify you are human|are you a robot|recaptcha|hcaptcha|turnstile/i, reason: "CAPTCHA / human verification gate detected" },
  { pattern: /access denied|you don't have permission to access|request blocked|automated access/i, reason: "WAF / anti-bot access restriction detected" },
  { pattern: /please enable javascript|javascript is required|enable cookies and reload/i, reason: "Client-side JavaScript / cookie gate required" },
];

function classifyScrapeResult(params: {
  httpStatus: number;
  resolvedUrl: string;
  html: string;
  title: string | null;
  bodyText: string;
  wordCount: number;
  scriptCount: number;
}): { scrapeStatus: ScrapeStatus; statusReason: string; needsJsRendering: boolean; isJsRendered: boolean } {
  const { httpStatus, resolvedUrl, html, title, bodyText, wordCount, scriptCount } = params;
  const isJsRendered = wordCount < 100 && scriptCount > 5;

  if (httpStatus === 401 || httpStatus === 403 || httpStatus === 429 || httpStatus === 451) {
    return {
      scrapeStatus: "blocked_or_restricted",
      statusReason: `HTTP ${httpStatus} returned by target server (crawler blocked or rate-limited)`,
      needsJsRendering: false,
      isJsRendered,
    };
  }

  if (httpStatus >= 500 || httpStatus === 0) {
    return {
      scrapeStatus: "error",
      statusReason: `Target server returned HTTP ${httpStatus || "network error"}`,
      needsJsRendering: false,
      isJsRendered,
    };
  }

  // Check for login/checkpoint URL redirects
  if (/\/login|\/checkpoint|\/challenge|\/auth/i.test(resolvedUrl)) {
    return {
      scrapeStatus: "blocked_or_restricted",
      statusReason: `Redirected to authentication/challenge URL (${resolvedUrl})`,
      needsJsRendering: isJsRendered,
      isJsRendered,
    };
  }

  const combinedText = `${title ?? ""}\n${bodyText}\n${html.slice(0, 6000)}`;
  for (const { pattern, reason } of BLOCK_PATTERNS) {
    if (pattern.test(combinedText)) {
      return {
        scrapeStatus: "blocked_or_restricted",
        statusReason: reason,
        needsJsRendering: isJsRendered,
        isJsRendered,
      };
    }
  }

  if (wordCount < 50 || bodyText.length < 250) {
    return {
      scrapeStatus: "partial_content",
      statusReason: isJsRendered
        ? `Minimal static HTML extracted (${wordCount} words, ${scriptCount} scripts) — headless browser rendering needed for full content`
        : `Suspiciously low extracted text (${wordCount} words, ${bodyText.length} chars)`,
      needsJsRendering: isJsRendered,
      isJsRendered,
    };
  }

  return {
    scrapeStatus: "ok",
    statusReason: `Extracted ${wordCount} words (${bodyText.length} chars) cleanly`,
    needsJsRendering: false,
    isJsRendered,
  };
}

const SOCIAL_PATTERNS: Array<{ platform: string; pattern: RegExp }> = [
  { platform: "YouTube", pattern: /(?:^|\.)youtube\.com|youtu\.be/i },
  { platform: "LinkedIn", pattern: /(?:^|\.)linkedin\.com/i },
  { platform: "X (Twitter)", pattern: /(?:^|\.)(?:twitter\.com|x\.com)/i },
  { platform: "Instagram", pattern: /(?:^|\.)instagram\.com/i },
  { platform: "Facebook", pattern: /(?:^|\.)facebook\.com/i },
  { platform: "GitHub", pattern: /(?:^|\.)github\.com/i },
  { platform: "TikTok", pattern: /(?:^|\.)tiktok\.com/i },
  { platform: "Reddit", pattern: /(?:^|\.)reddit\.com/i },
];

function extractSocialLinks($: cheerio.CheerioAPI, resolvedUrl: string): Array<{ platform: string; url: string }> {
  const found = new Map<string, string>();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") || "";
    try {
      const u = new URL(href, resolvedUrl);
      const host = u.hostname.replace(/^www\./, "").toLowerCase();
      for (const { platform, pattern } of SOCIAL_PATTERNS) {
        if (pattern.test(host) && !found.has(platform)) {
          found.set(platform, u.toString());
        }
      }
    } catch {}
  });
  return Array.from(found.entries()).map(([platform, url]) => ({ platform, url }));
}

async function fetchViaScraperApi(url: string, renderJs: boolean): Promise<{ html: string; httpStatus: number } | null> {
  const apiKey = process.env.SCRAPERAPI_API_KEY;
  if (!apiKey) return null;

  try {
    const params = new URLSearchParams({
      api_key: apiKey,
      url,
      ...(renderJs ? { render: "true" } : {}),
    });
    const endpoint = `https://api.scraperapi.com/?${params.toString()}`;
    console.log(`[ScraperAPI] Escalating ${url} (render=${renderJs})`);
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(25000) });
    if (!res.ok) {
      console.warn(`[ScraperAPI] HTTP ${res.status} for ${url}`);
      return null;
    }
    const html = await res.text();
    return { html, httpStatus: res.status };
  } catch (err) {
    console.warn(`[ScraperAPI] Failed for ${url}:`, err instanceof Error ? err.message : err);
    return null;
  }
}

function parseOnPageHtml(params: {
  url: string;
  resolvedUrl: string;
  httpStatus: number;
  responseHeaders: Record<string, string>;
  html: string;
  fetchMethod: "direct" | "scraperapi" | "scraperapi_rendered";
}): OnPageData {
  const { url, resolvedUrl, httpStatus, responseHeaders, html, fetchMethod } = params;
  const $ = cheerio.load(html);
  const scriptCount = $("script").length;

  // Extract social links BEFORE removing header/nav/footer where social icons usually live
  const socialLinks = extractSocialLinks($, resolvedUrl);

  // Remove non-content elements
  $("script, style, noscript, svg, nav, footer, header").remove();

  // Extract heading text
  const h1: string[] = [];
  const h2: string[] = [];
  const h3: string[] = [];
  $("h1").each((_, el) => { const t = $(el).text().trim(); if (t) h1.push(t); });
  $("h2").each((_, el) => { const t = $(el).text().trim(); if (t) h2.push(t); });
  $("h3").each((_, el) => { const t = $(el).text().trim(); if (t) h3.push(t); });

  // Meta tags
  const title = $("title").first().text().trim() || null;
  const metaDesc = $('meta[name="description"]').attr("content")?.trim() || null;
  const canonical = $('link[rel="canonical"]').attr("href")?.trim() || null;
  const robotsMeta = $('meta[name="robots"]').attr("content")?.trim() || null;
  const ogTitle = $('meta[property="og:title"]').attr("content")?.trim() || null;
  const ogDesc = $('meta[property="og:description"]').attr("content")?.trim() || null;
  const ogImage = $('meta[property="og:image"]').attr("content")?.trim() || null;
  const twitterCard = $('meta[name="twitter:card"]').attr("content")?.trim() || null;
  const viewport = $('meta[name="viewport"]').attr("content")?.trim() || null;
  const themeColor = $('meta[name="theme-color"]').attr("content")?.trim() || null;
  const lang = $("html").attr("lang")?.trim() || null;

  // Schema.org types
  const schemaTypes: string[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).html() || "{}");
      const type = data["@type"];
      if (typeof type === "string") schemaTypes.push(type);
      if (Array.isArray(type)) schemaTypes.push(...type);
    } catch {}
  });

  // Link analysis
  const baseHostname = new URL(resolvedUrl).hostname;
  let internalLinks = 0;
  let externalLinks = 0;
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") || "";
    try {
      const linkUrl = new URL(href, resolvedUrl);
      if (linkUrl.hostname === baseHostname) internalLinks++;
      else externalLinks++;
    } catch {}
  });

  // Image analysis
  let imageCount = 0;
  let imagesWithoutAlt = 0;
  $("img").each((_, el) => {
    imageCount++;
    const alt = $(el).attr("alt");
    if (!alt || alt.trim() === "") imagesWithoutAlt++;
  });

  // Body text for AI (expanded to 6000 chars for richer keyword & topic extraction)
  const bodyText = $("body").text().replace(/\s+/g, " ").trim();
  const charCount = bodyText.length;
  const wordCount = bodyText.split(/\s+/).filter(Boolean).length;
  const contentSnippet = bodyText.slice(0, 6000);
  const headingsText = [...h1, ...h2, ...h3].join(" ");

  const { scrapeStatus, statusReason, needsJsRendering, isJsRendered } = classifyScrapeResult({
    httpStatus,
    resolvedUrl,
    html,
    title,
    bodyText,
    wordCount,
    scriptCount,
  });

  return {
    url,
    resolvedUrl,
    httpStatus,
    responseHeaders,
    scrapeStatus,
    statusReason: fetchMethod !== "direct" ? `[${fetchMethod}] ${statusReason}` : statusReason,
    fetchMethod,
    needsJsRendering,
    charCount,
    title,
    metaDescription: metaDesc,
    h1,
    h2,
    h3,
    canonicalUrl: canonical,
    robotsMeta,
    ogTitle,
    ogDescription: ogDesc,
    ogImage,
    twitterCard,
    schemaTypes: [...new Set(schemaTypes)],
    wordCount,
    internalLinks,
    externalLinks,
    imageCount,
    imagesWithoutAlt,
    lang,
    viewport,
    themeColor,
    isJsRendered,
    contentSnippet,
    keywordsInTitle: extractKeywordsFromText(title || ""),
    keywordsInMeta: extractKeywordsFromText(metaDesc || ""),
    keywordsInHeadings: extractKeywordsFromText(headingsText),
    keywordsInBody: extractBodyKeywords(bodyText),
    socialLinks,
  };
}

/**
 * Crawl a URL and extract all on-page SEO signals.
 * Automatically escalates to ScraperAPI (with JS rendering) if direct HTTP
 * is blocked, rate-limited, or returns minimal/JS-rendered HTML.
 */
export async function crawlOnPage(url: string): Promise<OnPageData> {
  let directResult: OnPageData | null = null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
    });
    clearTimeout(timeout);

    const httpStatus = res.status;
    const resolvedUrl = res.url || url;
    const responseHeaders: Record<string, string> = {};
    for (const key of ["content-type", "server", "cache-control", "cf-ray", "x-frame-options", "www-authenticate"]) {
      const val = res.headers.get(key);
      if (val) responseHeaders[key] = val;
    }

    const html = await res.text();
    directResult = parseOnPageHtml({
      url,
      resolvedUrl,
      httpStatus,
      responseHeaders,
      html,
      fetchMethod: "direct",
    });

    console.log(
      `[OnPage] direct ${url} -> status=${httpStatus} scrapeStatus=${directResult.scrapeStatus} words=${directResult.wordCount} chars=${directResult.charCount}`
    );

    if (directResult.scrapeStatus === "ok") {
      return directResult;
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown network/fetch error";
    console.warn(`[OnPage] Direct fetch failed for ${url}:`, reason);
  }

  // Escalate to ScraperAPI (with JS rendering) if configured and direct fetch was blocked/partial/failed
  if (process.env.SCRAPERAPI_API_KEY) {
    const rendered = await fetchViaScraperApi(url, true);
    if (rendered && rendered.html.length > 0) {
      const parsed = parseOnPageHtml({
        url,
        resolvedUrl: directResult?.resolvedUrl || url,
        httpStatus: rendered.httpStatus,
        responseHeaders: directResult?.responseHeaders || {},
        html: rendered.html,
        fetchMethod: "scraperapi_rendered",
      });
      console.log(
        `[OnPage] ScraperAPI ${url} -> scrapeStatus=${parsed.scrapeStatus} words=${parsed.wordCount} chars=${parsed.charCount}`
      );
      if (!directResult || parsed.wordCount > directResult.wordCount || parsed.scrapeStatus === "ok") {
        return parsed;
      }
    }
  }

  return directResult ?? {
    ...ZERO_ONPAGE,
    url,
    resolvedUrl: url,
    scrapeStatus: "error",
    statusReason: "Direct fetch failed and ScraperAPI unavailable/failed",
  };
}
