"use client";

import React from "react";
import { SeoReport } from "@/lib/seo-schema";
import { computeUnifiedSeoScores } from "@/lib/scoring";
import { RadialBarChart, RadialBar, ResponsiveContainer, PolarAngleAxis } from "recharts";

interface Props { seoReport: SeoReport; }

function getScoreColor(score: number) {
  if (score >= 80) return "#30d158"; // Apple green
  if (score >= 60) return "#ffd60a"; // Apple yellow
  return "#ff453a";                   // Apple red
}

function getScoreLabel(score: number) {
  if (score >= 80) return "Excellent";
  if (score >= 60) return "Good";
  if (score >= 40) return "Fair";
  return "Needs Work";
}

/** Format an ISO timestamp or plain date string into a readable date.
 *  e.g. "2026-11-28T11:40:13.142Z" → "Nov 28, 2026" */
function formatAnalysisDate(raw: string | undefined | null): string {
  if (!raw) return "";
  try {
    const d = new Date(raw);
    if (isNaN(d.getTime())) return raw; // Not a valid date — return as-is
    return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return raw;
  }
}

function sanitizeDisplayText(text: string): string {
  return text
    .replace(/\$([0-9]+(?:\.[0-9]+)?\s*(?:\/\s*[0-9]+|%|ms|s)?)\$/g, "$1")
    .replace(/\bOms\b/g, "0ms");
}

function resolveEntityName(seoReport: SeoReport): string {
  const raw = seoReport?.meta?.entity_name?.trim();
  if (raw && !/^(unknown entity|unknown|n\/a|none|null)$/i.test(raw)) return raw;
  const urlOrDomain = seoReport?.diagnostics?.final_url || seoReport?.inventory?.unique_domains?.[0];
  if (urlOrDomain) {
    try {
      const host = urlOrDomain.includes("://") ? new URL(urlOrDomain).hostname : urlOrDomain;
      const clean = host.replace(/^www\./i, "");
      const parts = clean.split(".");
      const main = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
      if (main) return main.charAt(0).toUpperCase() + main.slice(1);
    } catch {}
  }
  return "Website";
}

export function ScoreHero({ seoReport }: Props) {
  const entityName = resolveEntityName(seoReport);
  const unified = computeUnifiedSeoScores(seoReport);
  const score = unified.overallScore;

  const diag = seoReport?.diagnostics;
  const scrapeBlocked = diag?.scrape_status === "blocked_or_restricted";
  const scrapePartial = diag?.scrape_status === "partial_content" || diag?.scrape_status === "error";
  const hasMissingPerf = !seoReport?.performance?.mobile_score || seoReport.performance.mobile_score === 0;

  const color = getScoreColor(score);
  const label = unified.label;
  const sentiment = seoReport?.content_analysis?.sentiment?.overall ?? "neutral";
  const analysisDate = formatAnalysisDate(seoReport?.meta?.analysis_date);

  const filteredStrengths = (seoReport?.summary?.key_strengths ?? [])
    .filter((s) => !(scrapeBlocked || hasMissingPerf) || !/\b(high score|excellent overall|perfect score|all checks passed)\b/i.test(s))
    .map(sanitizeDisplayText);
  const sanitizedIssues = (seoReport?.summary?.critical_issues ?? []).map(sanitizeDisplayText);

  const chartData = [{ value: score, fill: color }];

  return (
    <div className="glass-strong rounded-2xl shadow-apple-md overflow-hidden gradient-border print:break-inside-avoid">
      <div className="grid lg:grid-cols-[1fr_320px] gap-0">

        {/* Left — entity info & summary bullets */}
        <div className="px-7 py-7 lg:border-r border-border/60">
          <div className="flex items-start gap-4 mb-6">
            <div
              className="size-14 rounded-2xl flex items-center justify-center text-white text-xl font-bold shadow-apple-sm flex-shrink-0"
              style={{ background: `linear-gradient(135deg, ${color}cc, ${color})` }}
            >
              {entityName[0].toUpperCase()}
            </div>
            <div className="min-w-0">
              {/* Allow full entity name to wrap in PDF — no truncation */}
              <h2 className="text-2xl font-bold tracking-tight text-foreground break-words">
                {entityName}
              </h2>
              <p className="text-sm text-muted-foreground capitalize mt-0.5">
                {seoReport?.meta?.entity_type}
                {analysisDate ? ` · ${analysisDate}` : ""}
              </p>
              <span
                className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-0.5 rounded-full text-xs font-medium capitalize"
                style={{ background: `${color}18`, color }}
              >
                <span className="size-1.5 rounded-full" style={{ background: color }} />
                Sentiment: {sentiment}
              </span>
              {/* Notice when target blocked scraping or Core Web Vitals data is absent */}
              {(scrapeBlocked || scrapePartial || hasMissingPerf) && (
                <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/8 border border-amber-500/15 px-2.5 py-1 rounded-lg inline-block">
                  {scrapeBlocked
                    ? `⚠ Crawl restricted (${diag?.scrape_reason || "anti-bot / login wall"}) — score reflects partial signals only`
                    : scrapePartial
                    ? `⚠ Partial content scraped (${diag?.word_count ?? 0} words) — ${diag?.scrape_reason || "JS rendering required"}`
                    : "⚠ Core Web Vitals data unavailable — score reflects technical signals only"}
                </p>
              )}
            </div>
          </div>

          {/* Summary bullets grid */}
          <div className="grid sm:grid-cols-2 gap-3">
            {/* Strengths */}
            {filteredStrengths.slice(0, 3).map((s, i) => (
              <div key={i} className="flex items-start gap-2.5 p-3 rounded-xl bg-green-500/6 border border-green-500/12 print:break-inside-avoid">
                <span className="mt-0.5 size-4 rounded-full bg-green-500/15 flex items-center justify-center flex-shrink-0">
                  <span className="size-1.5 rounded-full bg-green-500" />
                </span>
                {/* Use break-words so long strings don't clip in PDF */}
                <p className="text-xs text-foreground leading-relaxed break-words">{s}</p>
              </div>
            ))}
            {/* Critical issues */}
            {sanitizedIssues.slice(0, 1).map((s, i) => (
              <div key={i} className="flex items-start gap-2.5 p-3 rounded-xl bg-red-500/6 border border-red-500/12 print:break-inside-avoid">
                <span className="mt-0.5 size-4 rounded-full bg-red-500/15 flex items-center justify-center flex-shrink-0">
                  <span className="size-1.5 rounded-full bg-red-500" />
                </span>
                <p className="text-xs text-foreground leading-relaxed break-words">{s}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right — radial score gauge */}
        <div className="flex flex-col items-center justify-center px-7 py-7 bg-muted/20">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-widest mb-2">
            SEO Score
          </p>
          {hasMissingPerf && (
            <p className="text-[10px] text-amber-500/80 mb-1 text-center">Partial data</p>
          )}
          <div className="relative w-52 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <RadialBarChart
                cx="50%"
                cy="50%"
                innerRadius="68%"
                outerRadius="90%"
                barSize={14}
                data={chartData}
                startAngle={225}
                endAngle={-45}
              >
                <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
                {/* Background track */}
                <RadialBar
                  dataKey="value"
                  cornerRadius={8}
                  background={{ fill: "rgba(128,128,128,0.12)" }}
                  angleAxisId={0}
                />
              </RadialBarChart>
            </ResponsiveContainer>
            {/* Centre text */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-5xl font-bold tabular-nums" style={{ color }}>
                {score}
              </span>
              <span className="text-sm text-muted-foreground mt-1 font-medium">/ 100</span>
              <span className="text-xs font-semibold mt-1 uppercase tracking-wider" style={{ color }}>
                {label}
              </span>
            </div>
          </div>
          {/* Tick marks */}
          <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
            {[["#ff453a","< 40"],["#ffd60a","40–79"],["#30d158","80+"]].map(([c,l]) => (
              <span key={l} className="flex items-center gap-1">
                <span className="size-2 rounded-full flex-shrink-0" style={{ background: c }} />
                {l}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
