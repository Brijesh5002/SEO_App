import { ApiSourceStatus } from "./crawler/types";

export interface SerpResult {
  position: number;
  title: string;
  url: string;
  snippet: string;
}

export interface SerpData {
  keyword: string;
  results: SerpResult[];
  relatedKeywords: string[];
  peopleAlsoAsk: string[];
  knowledgeGraph?: {
    title?: string;
    type?: string;
    description?: string;
  };
  status: ApiSourceStatus;
  statusReason: string;
  httpStatus?: number;
}

/**
 * Fetch live Google SERP organic rankings, related searches, People Also Ask,
 * and knowledge graph using SerpAPI (https://serpapi.com/search.json).
 */
export async function scrapeSerp(keyword: string, country: string = "us"): Promise<SerpData> {
  const apiKey = process.env.SERP_API_KEY;
  if (!apiKey) {
    const reason = "SERP_API_KEY is not configured in environment";
    console.warn(`[SerpAPI] ${reason}`);
    return {
      keyword,
      results: [],
      relatedKeywords: [],
      peopleAlsoAsk: [],
      status: "unavailable",
      statusReason: reason,
    };
  }

  console.log(`[SerpAPI] Fetching Google SERP data for: "${keyword}"`);

  try {
    const params = new URLSearchParams({
      engine: "google",
      q: keyword,
      api_key: apiKey,
      gl: country.toLowerCase(),
      hl: "en",
      num: "20",
    });

    const url = `https://serpapi.com/search.json?${params.toString()}`;
    const response = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      const bodyText = await response.text().catch(() => "");
      const status: ApiSourceStatus =
        response.status === 429 ? "rate_limited" :
        response.status === 401 || response.status === 403 ? "unavailable" : "error";
      const reason = `SerpAPI returned HTTP ${response.status}${bodyText ? `: ${bodyText.slice(0, 120)}` : ""}`;
      console.warn(`[SerpAPI] ${reason} for "${keyword}"`);
      return {
        keyword,
        results: [],
        relatedKeywords: [],
        peopleAlsoAsk: [],
        status,
        statusReason: reason,
        httpStatus: response.status,
      };
    }

    const data = await response.json();

    if (data?.error) {
      const errMsg = String(data.error);
      const status: ApiSourceStatus =
        /rate limit|quota|searches/i.test(errMsg) ? "rate_limited" :
        /invalid api key|unauthorized/i.test(errMsg) ? "unavailable" : "error";
      console.warn(`[SerpAPI] API error for "${keyword}": ${errMsg}`);
      return {
        keyword,
        results: [],
        relatedKeywords: [],
        peopleAlsoAsk: [],
        status,
        statusReason: `SerpAPI error: ${errMsg}`,
        httpStatus: response.status,
      };
    }

    // Extract organic results
    const organicRaw: Array<{
      position?: number;
      title?: string;
      link?: string;
      snippet?: string;
    }> = Array.isArray(data?.organic_results) ? data.organic_results : [];

    const results: SerpResult[] = organicRaw
      .filter((r) => r.title && r.link)
      .slice(0, 20)
      .map((r, idx) => ({
        position: typeof r.position === "number" ? r.position : idx + 1,
        title: String(r.title).trim(),
        url: String(r.link).trim(),
        snippet: String(r.snippet ?? "").trim(),
      }));

    // Extract related searches (great source of keyword clusters)
    const relatedRaw: Array<{ query?: string }> = Array.isArray(data?.related_searches)
      ? data.related_searches
      : [];
    const relatedKeywords = relatedRaw
      .map((r) => String(r.query ?? "").trim())
      .filter(Boolean);

    // Extract People Also Ask questions (informational keywords)
    const paaRaw: Array<{ question?: string }> = Array.isArray(data?.related_questions)
      ? data.related_questions
      : [];
    const peopleAlsoAsk = paaRaw
      .map((q) => String(q.question ?? "").trim())
      .filter(Boolean);

    // Extract knowledge graph if present
    const kg = data?.knowledge_graph
      ? {
          title: data.knowledge_graph.title ? String(data.knowledge_graph.title) : undefined,
          type: data.knowledge_graph.type ? String(data.knowledge_graph.type) : undefined,
          description: data.knowledge_graph.description ? String(data.knowledge_graph.description) : undefined,
        }
      : undefined;

    console.log(
      `[SerpAPI] Extracted ${results.length} organic results, ${relatedKeywords.length} related keywords, ${peopleAlsoAsk.length} PAA for "${keyword}"`
    );

    if (results.length === 0 && relatedKeywords.length === 0) {
      return {
        keyword,
        results: [],
        relatedKeywords: [],
        peopleAlsoAsk,
        knowledgeGraph: kg,
        status: "no_data",
        statusReason: `SerpAPI returned 0 organic results for "${keyword}"`,
        httpStatus: response.status,
      };
    }

    return {
      keyword,
      results: results.slice(0, 20),
      relatedKeywords,
      peopleAlsoAsk,
      knowledgeGraph: kg,
      status: "ok",
      statusReason: `SerpAPI returned ${results.length} organic results and ${relatedKeywords.length} related keywords`,
      httpStatus: response.status,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const status: ApiSourceStatus = /abort|timeout/i.test(msg) ? "timeout" : "error";
    console.error(`[SerpAPI] Error fetching SERP for "${keyword}":`, msg);
    return {
      keyword,
      results: [],
      relatedKeywords: [],
      peopleAlsoAsk: [],
      status,
      statusReason: `SerpAPI request failed: ${msg}`,
    };
  }
}

/**
 * Search third-party web mentions & citations for a domain via SerpAPI
 * (`"domain" -site:domain`) to discover referring domains, sources, and backlinks.
 */
export async function scrapeDomainMentions(resolvedUrl: string, country: string = "us"): Promise<SerpData> {
  let domain = resolvedUrl;
  try {
    domain = new URL(resolvedUrl).hostname.replace(/^www\./, "");
  } catch {}
  return scrapeSerp(`"${domain}" -site:${domain}`, country);
}

/**
 * Search Google for direct competitors & alternatives for the target domain.
 */
export async function scrapeCompetitorSerp(resolvedUrl: string, country: string = "us"): Promise<SerpData> {
  let domain = resolvedUrl;
  try {
    domain = new URL(resolvedUrl).hostname.replace(/^www\./, "");
  } catch {}
  return scrapeSerp(`${domain} competitors OR alternatives`, country);
}

/**
 * Search Google for indexed sub-pages on the target domain (`site:domain`)
 * to discover real site architecture, topics, and page-level keywords.
 */
export async function scrapeSiteIndex(resolvedUrl: string, country: string = "us"): Promise<SerpData> {
  let domain = resolvedUrl;
  try {
    domain = new URL(resolvedUrl).hostname.replace(/^www\./, "");
  } catch {}
  return scrapeSerp(`site:${domain}`, country);
}
