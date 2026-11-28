"use client";

import React from "react";
import { SeoReport } from "@/lib/seo-schema";
import { Search, Globe, Target, Users, Link2, BarChart3 } from "lucide-react";

interface Props { seoReport: SeoReport; }

interface Pill {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  icon: any;
  label: string;
  value: string | number;
  color: string;
  bg: string;
  /** True when the underlying data fetch returned nothing — renders "N/A" badge */
  unavailable?: boolean;
}

/** Returns "N/A" when a numeric count is 0 or undefined so we don't display raw zeros. */
function metricValue(raw: number | undefined | null, formatter?: (n: number) => string): string | number {
  if (raw === undefined || raw === null || raw === 0) return "N/A";
  return formatter ? formatter(raw) : raw;
}

export function MetricPills({ seoReport }: Props) {
  const backlinkRaw = seoReport?.backlink_analysis?.total_backlinks;
  const pills: Pill[] = [
    {
      icon: Search,
      label: "Keywords",
      value: metricValue(seoReport?.keywords?.content_keywords?.length),
      color: "text-blue-500",
      bg: "bg-blue-500/10",
      unavailable: !seoReport?.keywords?.content_keywords?.length,
    },
    {
      icon: Globe,
      label: "Sources",
      value: metricValue(seoReport?.inventory?.total_sources),
      color: "text-green-500",
      bg: "bg-green-500/10",
      unavailable: !seoReport?.inventory?.total_sources,
    },
    {
      icon: Target,
      label: "Domains",
      value: metricValue(seoReport?.inventory?.unique_domains?.length),
      color: "text-orange-500",
      bg: "bg-orange-500/10",
      unavailable: !seoReport?.inventory?.unique_domains?.length,
    },
    {
      icon: Users,
      label: "Competitors",
      value: metricValue(seoReport?.competitors?.length),
      color: "text-purple-500",
      bg: "bg-purple-500/10",
      unavailable: !seoReport?.competitors?.length,
    },
    {
      icon: Link2,
      label: "Backlinks",
      value: metricValue(
        backlinkRaw,
        (n) =>
          n >= 1_000_000
            ? `${(n / 1_000_000).toFixed(1)}M`
            : n >= 1_000
            ? `${(n / 1_000).toFixed(0)}K`
            : String(n),
      ),
      color: "text-cyan-500",
      bg: "bg-cyan-500/10",
      unavailable: !backlinkRaw,
    },
    {
      icon: BarChart3,
      label: "Platforms",
      value: metricValue(seoReport?.social_presence?.platforms?.length),
      color: "text-pink-500",
      bg: "bg-pink-500/10",
      unavailable: !seoReport?.social_presence?.platforms?.length,
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 print:grid-cols-3 gap-3 stagger-children">
      {pills.map(({ icon: Icon, label, value, color, bg, unavailable }) => (
        <div
          key={label}
          className="glass rounded-xl px-4 py-3.5 shadow-apple text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-apple-md print:break-inside-avoid min-w-0"
        >
          <div className={`inline-flex size-8 rounded-lg ${bg} items-center justify-center mb-2`}>
            <Icon className={`size-4 ${unavailable ? "text-muted-foreground" : color}`} />
          </div>
          <div className={`font-bold tabular-nums leading-tight whitespace-nowrap ${unavailable ? "text-muted-foreground text-sm" : "text-xl text-foreground"}`}>
            {unavailable ? "Unavailable" : value}
          </div>
          <div className="text-[10px] text-muted-foreground mt-1 font-medium uppercase tracking-wide whitespace-nowrap">{label}</div>
          {unavailable && (
            <div className="text-[9px] text-muted-foreground/70 mt-0.5 whitespace-nowrap">Scan incomplete</div>
          )}
        </div>
      ))}
    </div>
  );
}
