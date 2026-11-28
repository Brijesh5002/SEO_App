// lib/scoring.ts
// Single source of truth for SEO Score & Seobility 3-Pillar Health Score
// Ensures ScoreHero, OverallScoreCard, SeobilityPanel, and stored summary.overall_score
// always match 100% consistently for every domain.

export interface UnifiedSeoScores {
  overallScore: number;
  techMetaScore: number;
  structureScore: number;
  contentScore: number;
  contentScoreUnavailable: boolean;
  label: "Excellent" | "Good" | "Fair" | "Needs Work";
  healthLabel: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function computeUnifiedSeoScores(seoReport: any): UnifiedSeoScores {
  const tech = seoReport?.technical;
  const perf = seoReport?.performance;
  const kwCount = seoReport?.keywords?.content_keywords?.length ?? 0;
  const scrapeBlocked = seoReport?.diagnostics?.scrape_status === "blocked_or_restricted";

  // Pillar 1: Tech & Meta SEO (0–100)
  const techMetaScore = Math.min(
    100,
    (tech?.is_https ? 20 : 0) +
      (tech?.ssl_valid ? 20 : 0) +
      (tech?.has_robots_txt && !tech?.robots_disallows_all ? 20 : tech?.has_robots_txt ? 10 : 0) +
      (tech?.has_sitemap ? 20 : 0) +
      (tech?.has_structured_data ? 20 : 10)
  );

  // Pillar 2: Structure & Crawlability (0–100)
  const structureScore = Math.min(
    100,
    (tech?.has_sitemap ? 30 : 15) +
      (tech?.response_code === 200 ? 30 : tech?.response_code && tech.response_code < 400 ? 20 : 10) +
      (tech?.has_hreflang ? 20 : 10) +
      20
  );

  // Pillar 3: Content Quality & Core Web Vitals (0–100)
  const mobileScore = perf?.mobile_score && perf.mobile_score > 0 ? Number(perf.mobile_score) : 0;
  const contentScoreUnavailable = mobileScore === 0 && kwCount === 0;

  let contentScore = 0;
  if (!contentScoreUnavailable) {
    // 65% from Lighthouse/HTTP mobile performance, 35% from keyword & content breadth
    const perfPart = mobileScore > 0 ? Math.round(mobileScore * 0.65) : 0;
    const kwPart =
      kwCount >= 15 ? 35 :
      kwCount >= 10 ? 30 :
      kwCount >= 5 ? 24 :
      kwCount > 0 ? 15 : 0;
    contentScore = Math.min(100, perfPart + kwPart);
  }

  let overallScore = contentScoreUnavailable
    ? Math.round((techMetaScore * 0.35 + structureScore * 0.30) / 0.65)
    : Math.round(techMetaScore * 0.35 + structureScore * 0.30 + contentScore * 0.35);

  if (scrapeBlocked) {
    overallScore = Math.min(overallScore, 75);
  }

  const label: UnifiedSeoScores["label"] =
    overallScore >= 80 ? "Excellent" :
    overallScore >= 60 ? "Good" :
    overallScore >= 40 ? "Fair" : "Needs Work";

  const healthLabel = contentScoreUnavailable
    ? "Partial (Tech & Structure only)"
    : overallScore >= 80
    ? "Excellent Optimization"
    : overallScore >= 60
    ? "Good — Minor Issues"
    : "Needs Optimization";

  return {
    overallScore,
    techMetaScore,
    structureScore,
    contentScore,
    contentScoreUnavailable,
    label,
    healthLabel,
  };
}

/**
 * Compute actual report confidence (0.0 – 1.0) based on crawl & API data completeness
 * and verification quality rather than defaulting to 0.5 (50%).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function computeConfidenceScore(seoReport: any): number {
  let score = 0;

  // 1. On-page scrape quality (max 0.25)
  const scrapeStatus = seoReport?.diagnostics?.scrape_status;
  if (scrapeStatus === "ok") {
    score += 0.25;
  } else if (scrapeStatus === "partial_content") {
    score += 0.12;
  } else if (scrapeStatus === "blocked_or_restricted" || scrapeStatus === "error") {
    score += 0.04;
  } else {
    // Legacy report without diagnostics — infer from keywords/sources
    score += (seoReport?.keywords?.content_keywords?.length ?? 0) > 0 ? 0.18 : 0.08;
  }

  // 2. Technical crawl (max 0.15)
  const tech = seoReport?.technical;
  if (tech?.response_code === 200 && tech?.ssl_valid) {
    score += 0.15;
  } else if (tech?.is_https || tech?.response_code > 0) {
    score += 0.08;
  }

  // 3. Performance / Core Web Vitals accuracy (max 0.20)
  const perf = seoReport?.performance;
  if (perf?.mobile_score && perf.mobile_score > 0) {
    score += perf.is_estimated ? 0.12 : 0.20;
  }

  // 4. Sources & SERP breadth (max 0.20)
  const totalSources = seoReport?.inventory?.total_sources ?? seoReport?.meta?.data_sources_count ?? 0;
  if (totalSources >= 15) score += 0.20;
  else if (totalSources >= 8) score += 0.14;
  else if (totalSources >= 3) score += 0.08;
  else if (totalSources > 0) score += 0.03;

  // 5. Keywords, Competitors & Citations (max 0.20)
  const kwCount = seoReport?.keywords?.content_keywords?.length ?? 0;
  const compCount = seoReport?.competitors?.length ?? 0;
  const blCount = seoReport?.backlink_analysis?.backlink_sources?.length ?? 0;

  score += kwCount >= 10 ? 0.10 : kwCount > 0 ? 0.05 : 0;
  score += compCount >= 3 ? 0.05 : compCount > 0 ? 0.03 : 0;
  score += blCount >= 3 ? 0.05 : blCount > 0 ? 0.03 : 0;

  return Math.round(Math.min(0.98, Math.max(0.15, score)) * 100) / 100;
}
