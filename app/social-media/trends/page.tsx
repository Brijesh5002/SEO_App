"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { AreaChart, Area, ResponsiveContainer } from "recharts";
import {
  TrendingUp,
  Bookmark,
  CalendarPlus,
  Trash2,
  Flame,
} from "lucide-react";
import { useCadenceStore } from "@/lib/social/store";
import { Button } from "@/components/ui/button";

interface TrendItem {
  id: string;
  platform: string;
  title: string;
  topicType: string;
  category: string;
  country: string;
  timeRange: string;
  growthPct: number;
  volume: string;
  format: string;
  sparkline: number[];
  isDemo: boolean;
}

interface SavedTrendRow {
  id: string;
  platform: string;
  title: string;
  category: string;
  growthPct: number;
  volume: string;
  format: string;
}

const PLATFORM_TABS = ["All", "YouTube", "Instagram", "X", "TikTok", "LinkedIn", "Reddit", "Google Trends"];
const CATEGORIES = ["All", "Tech", "Marketing", "Fitness", "Lifestyle", "Fashion", "Gaming", "Sports"];
const COUNTRIES = ["All", "US", "UK", "CA", "IN"];
const RANGES = ["24h", "7d", "30d"] as const;

export default function TrendsExplorerPage() {
  const router = useRouter();
  const { globalSearch, setDraftPrefill } = useCadenceStore();
  const [platform, setPlatform] = useState("All");
  const [category, setCategory] = useState("All");
  const [country, setCountry] = useState("All");
  const [timeRange, setTimeRange] = useState<"24h" | "7d" | "30d">("7d");
  const [trends, setTrends] = useState<TrendItem[]>([]);
  const [saved, setSaved] = useState<SavedTrendRow[]>([]);
  const [isDemo, setIsDemo] = useState(true);
  const [loading, setLoading] = useState(true);

  const loadTrends = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        platform,
        category,
        country,
        timeRange,
        ...(globalSearch ? { search: globalSearch } : {}),
      });
      const res = await fetch(`/api/social/trends?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTrends(data.trends || []);
        setSaved(data.saved || []);
        setIsDemo(Boolean(data.isDemo));
      }
    } finally {
      setLoading(false);
    }
  }, [platform, category, country, timeRange, globalSearch]);

  useEffect(() => {
    loadTrends();
  }, [loadTrends]);

  const handleSaveIdea = async (t: TrendItem) => {
    const res = await fetch("/api/social/trends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        platform: t.platform,
        title: t.title,
        category: t.category,
        country: t.country,
        growthPct: t.growthPct,
        volume: t.volume,
        format: t.format,
      }),
    });
    if (res.ok) {
      const created = await res.json();
      setSaved((prev) => [created, ...prev]);
    }
  };

  const handleDeleteSaved = async (id: string) => {
    setSaved((prev) => prev.filter((s) => s.id !== id));
    await fetch(`/api/social/trends?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  };

  const handleAddToCalendar = (t: TrendItem) => {
    setDraftPrefill({
      title: t.title,
      caption: `Format: ${t.format} (${t.topicType})`,
      platforms: [t.platform === "Google Trends" ? "YouTube" : t.platform],
      hashtags: [`#${t.category.replace(/\s+/g, "")}`, "#Trending"],
    });
    router.push("/social-media/calendar");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <TrendingUp className="size-6 text-primary" />
            Trends Explorer
            {isDemo && (
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                Demo data
              </span>
            )}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Discover rising hashtags, topics, sounds, and viral post formats across platforms.
          </p>
        </div>
      </div>

      {/* Platform Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {PLATFORM_TABS.map((p) => (
          <button
            key={p}
            onClick={() => setPlatform(p)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
              platform === p
                ? "bg-primary text-white shadow-xs"
                : "bg-muted/50 text-muted-foreground hover:text-foreground"
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      {/* Niche / Country / Time Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>Niche: {c}</option>
          ))}
        </select>
        <select
          aria-label="Filter by country"
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground"
        >
          {COUNTRIES.map((c) => (
            <option key={c} value={c}>Country: {c}</option>
          ))}
        </select>
        <div className="inline-flex rounded-xl p-1 bg-muted/50 border border-border/50">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setTimeRange(r)}
              className={`px-3 py-1 rounded-lg text-xs font-medium ${
                timeRange === r ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Trend Cards */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-48 rounded-2xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : trends.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          No trends matched those filters. Try widening Niche or Time Range.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {trends.map((t) => (
            <motion.div
              key={t.id}
              layout
              className="rounded-2xl border border-border/70 bg-card p-5 flex flex-col justify-between gap-4 shadow-xs hover:border-primary/40 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                    {t.platform} · {t.topicType}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-green-500">
                    <Flame className="size-3.5" />+{t.growthPct}%
                  </span>
                </div>
                <h2 className="text-sm font-semibold text-foreground leading-snug">{t.title}</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Format: {t.format}
                </p>
              </div>

              {/* Mini Sparkline + Volume */}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground block">Volume</span>
                  <span className="text-sm font-bold text-foreground tabular-nums">{t.volume}</span>
                </div>
                <div className="w-28 h-12">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={t.sparkline.map((v, i) => ({ i, v }))}>
                      <Area
                        type="monotone"
                        dataKey="v"
                        stroke="#6366f1"
                        fill="#6366f1"
                        fillOpacity={0.18}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 pt-2 border-t border-border/50">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleSaveIdea(t)}
                  className="flex-1 h-8 rounded-xl text-xs gap-1"
                >
                  <Bookmark className="size-3.5" />
                  Save idea
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleAddToCalendar(t)}
                  className="flex-1 h-8 rounded-xl text-xs gap-1"
                >
                  <CalendarPlus className="size-3.5" />
                  Add to calendar
                </Button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Saved Ideas */}
      <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Saved Trend Ideas ({saved.length})</h2>
        {saved.length === 0 ? (
          <p className="text-xs text-muted-foreground">No saved ideas yet. Click "Save idea" on any trend above.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {saved.map((s) => (
              <div key={s.id} className="p-3 rounded-xl border border-border/60 bg-background/50 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-primary">{s.platform} · +{s.growthPct}%</span>
                  <p className="text-xs font-semibold text-foreground truncate">{s.title}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{s.format}</p>
                </div>
                <button
                  onClick={() => handleDeleteSaved(s.id)}
                  aria-label="Remove saved idea"
                  className="p-1 rounded-lg text-muted-foreground hover:text-red-500"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
