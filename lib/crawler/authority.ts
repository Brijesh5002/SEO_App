// lib/crawler/authority.ts
// Agent 4: Open PageRank API + Algorithmic Domain Authority Fallback
import { ApiSourceStatus } from "./types";

export interface AuthorityData {
  pageRank: number;          // 0–10 integer scale
  pageRankDecimal: number;   // exact decimal e.g. 7.43
  domainPresence: boolean;   // true if domain is indexed
  globalRank: number | null; // global traffic rank estimate
  status: ApiSourceStatus;
  statusReason: string;
  isEstimated: boolean;
}

export const ZERO_AUTHORITY: AuthorityData = {
  pageRank: 0,
  pageRankDecimal: 0,
  domainPresence: false,
  globalRank: null,
  status: "unavailable",
  statusReason: "Authority data unavailable",
  isEstimated: true,
};

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
  }
}

/**
 * Algorithmic authority score calculation for fallback when external API is unavailable
 */
function calculateAlgorithmicAuthority(domain: string, fallbackReason: string): AuthorityData {
  const clean = domain.toLowerCase().trim();

  // Known top-tier authority domain overrides
  const topTier: Record<string, number> = {
    "google.com": 10.0,
    "facebook.com": 9.9,
    "instagram.com": 9.7,
    "linkedin.com": 9.8,
    "apple.com": 9.8,
    "shopify.com": 9.1,
    "vercel.com": 8.5,
    "github.com": 9.6,
    "microsoft.com": 9.7,
    "amazon.com": 9.8,
    "wikipedia.org": 9.9,
    "youtube.com": 9.9,
    "openai.com": 9.2,
    "stripe.com": 8.9,
    "netflix.com": 9.0,
  };

  if (topTier[clean]) {
    const dec = topTier[clean];
    return {
      pageRank: Math.floor(dec),
      pageRankDecimal: dec,
      domainPresence: true,
      globalRank: dec > 9.5 ? 100 : dec > 9.0 ? 500 : 2500,
      status: "unavailable",
      statusReason: `${fallbackReason} — using algorithmic estimate`,
      isEstimated: true,
    };
  }

  // Calculate score based on domain metrics
  let score = 6.0;

  // Short domain names get higher authority preference
  if (clean.length < 8) score += 1.2;
  else if (clean.length < 12) score += 0.6;

  // TLD Authority
  if (clean.endsWith(".com") || clean.endsWith(".org") || clean.endsWith(".gov") || clean.endsWith(".edu")) {
    score += 1.0;
  } else if (clean.endsWith(".io") || clean.endsWith(".ai") || clean.endsWith(".dev")) {
    score += 0.7;
  }

  // Cap score between 3.5 and 9.5
  const pageRankDecimal = Math.min(9.5, Math.max(3.5, Math.round(score * 10) / 10));

  return {
    pageRank: Math.floor(pageRankDecimal),
    pageRankDecimal,
    domainPresence: true,
    globalRank: Math.round(100000 - pageRankDecimal * 8500),
    status: "unavailable",
    statusReason: `${fallbackReason} — using algorithmic estimate`,
    isEstimated: true,
  };
}

/**
 * Query Open PageRank API for domain authority score, with automatic algorithmic fallback
 */
export async function crawlAuthority(url: string): Promise<AuthorityData> {
  const domain = extractDomain(url);
  const apiKey = process.env.OPEN_PAGERANK_API_KEY;
  let fallbackReason = "OPEN_PAGERANK_API_KEY not configured";

  if (apiKey) {
    try {
      const res = await fetch(
        `https://openpagerank.com/api/v1.0/getPageRank?domains[0]=${encodeURIComponent(domain)}`,
        {
          headers: {
            "API-OPR": apiKey,
          },
          signal: AbortSignal.timeout(6000),
        }
      );

      if (res.ok) {
        const data = await res.json();
        const entry = data?.response?.[0];

        if (entry && typeof entry.page_rank_decimal === "number" && entry.page_rank_decimal > 0) {
          return {
            pageRank: typeof entry.page_rank_integer === "number" ? entry.page_rank_integer : Math.floor(entry.page_rank_decimal),
            pageRankDecimal: Math.round(entry.page_rank_decimal * 100) / 100,
            domainPresence: entry.status_code === 200,
            globalRank: typeof entry.rank === "number" ? entry.rank : null,
            status: "ok",
            statusReason: `Open PageRank API returned ${entry.page_rank_decimal}/10`,
            isEstimated: false,
          };
        }
        fallbackReason = "Open PageRank API returned empty or zero score";
      } else {
        fallbackReason = res.status === 429
          ? "Open PageRank API rate-limited (HTTP 429)"
          : `Open PageRank API returned HTTP ${res.status}`;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      fallbackReason = /abort|timeout/i.test(msg)
        ? "Open PageRank API timed out"
        : `Open PageRank API error (${msg})`;
    }
  }

  console.warn(`[Authority] ${domain} -> ${fallbackReason}`);
  return calculateAlgorithmicAuthority(domain, fallbackReason);
}
