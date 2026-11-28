"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import {
  BarChart3,
  Users,
  Eye,
  TrendingUp,
  Clock,
  Upload,
  Download,
  Printer,
  GitCompare,
} from "lucide-react";
import { useCadenceStore, CreatorSummary } from "@/lib/social/store";
import type { CreatorAnalyticsSummary } from "@/lib/social/providers/analytics";
import { Button } from "@/components/ui/button";

const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#06b6d4"];
const TIME_SLOTS = ["6am", "9am", "12pm", "3pm", "6pm", "9pm"];

export default function CreatorAnalyticsPage() {
  const { activeCreatorId, setActiveCreatorId } = useCadenceStore();
  const [creators, setCreators] = useState<CreatorSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [compareId, setCompareId] = useState<string>("none");
  const [days, setDays] = useState<number>(14);
  const [primary, setPrimary] = useState<CreatorAnalyticsSummary | null>(null);
  const [comparison, setComparison] = useState<CreatorAnalyticsSummary | null>(null);
  const [isDemo, setIsDemo] = useState(true);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetch("/api/social/creators", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: CreatorSummary[]) => {
        setCreators(list);
        if (list.length > 0) {
          const initial =
            activeCreatorId !== "all" && list.some((c) => c.id === activeCreatorId)
              ? activeCreatorId
              : list[0].id;
          setSelectedId(initial);
        }
      })
      .catch(() => {});
  }, [activeCreatorId]);

  const loadAnalytics = useCallback(async () => {
    if (!selectedId) return;
    const params = new URLSearchParams({
      creatorId: selectedId,
      compareId,
      days: String(days),
    });
    const res = await fetch(`/api/social/analytics?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setPrimary(data.primary);
      setComparison(data.comparison);
      setIsDemo(Boolean(data.isDemo));
    }
  }, [selectedId, compareId, days]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedId) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      setImportMsg("CSV must have a header row and at least 1 data row.");
      return;
    }
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(",").map((c) => c.trim());
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => { obj[h] = cols[i] || ""; });
      return {
        date: obj.date || new Date().toISOString(),
        platform: obj.platform || "Imported",
        followers: Number(obj.followers || 0),
        reach: Number(obj.reach || 0),
        impressions: Number(obj.impressions || 0),
        engagementRate: Number(obj.engagementrate || obj.engagement || 0),
        avgViews: Number(obj.avgviews || obj.views || 0),
      };
    });

    const res = await fetch("/api/social/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ creatorId: selectedId, rows }),
    });
    if (res.ok) {
      setImportMsg(`Imported ${rows.length} analytics rows for ${primary?.creatorName || "creator"}.`);
      loadAnalytics();
    } else {
      setImportMsg("Failed to import CSV.");
    }
    e.target.value = "";
  };

  const handleExportCsv = () => {
    if (!primary) return;
    const header = "date,followers,reach,impressions,engagementRate";
    const body = primary.timeSeries.map(
      (r) => `${r.date},${r.followers},${r.reach},${r.impressions},${r.engagementRate}`
    );
    const csv = [header, ...body].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${primary.creatorName.replace(/\s+/g, "_")}_analytics.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const mergedGrowthData = (primary?.timeSeries || []).map((row, idx) => ({
    date: row.date,
    primaryFollowers: row.followers,
    compareFollowers: comparison?.timeSeries?.[idx]?.followers ?? null,
    primaryReach: row.reach,
  }));

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <BarChart3 className="size-6 text-primary" />
            Creator Analytics
            {isDemo && (
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                Demo data
              </span>
            )}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Track follower velocity, engagement, demographics, and compare two creators side by side.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <select
            aria-label="Primary creator"
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setActiveCreatorId(e.target.value);
            }}
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground"
          >
            {creators.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.handle})</option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 h-9">
            <GitCompare className="size-3.5 text-muted-foreground" />
            <select
              aria-label="Compare with creator"
              value={compareId}
              onChange={(e) => setCompareId(e.target.value)}
              className="bg-transparent text-xs font-medium text-foreground focus:outline-none"
            >
              <option value="none">Compare: None</option>
              {creators
                .filter((c) => c.id !== selectedId)
                .map((c) => (
                  <option key={c.id} value={c.id}>vs {c.name}</option>
                ))}
            </select>
          </div>

          <select
            aria-label="Date range"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground"
          >
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={30}>Last 30 days</option>
          </select>

          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            onChange={handleCsvImport}
            className="hidden"
          />
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} className="h-9 rounded-xl gap-1.5 text-xs">
            <Upload className="size-3.5" />
            Import CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-9 rounded-xl gap-1.5 text-xs">
            <Download className="size-3.5" />
            CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()} className="h-9 rounded-xl gap-1.5 text-xs">
            <Printer className="size-3.5" />
            PDF
          </Button>
        </div>
      </div>

      {importMsg && (
        <div className="text-xs px-3 py-2 rounded-xl bg-green-500/10 text-green-600 dark:text-green-400 border border-green-500/20">
          {importMsg}
        </div>
      )}

      {primary && (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-2xl border border-border/70 bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>Followers</span>
                <Users className="size-4 text-primary" />
              </div>
              <div className="text-2xl font-bold text-foreground tabular-nums">
                {primary.followers.toLocaleString()}
              </div>
              <div className="text-xs text-green-500 font-semibold mt-0.5">
                +{primary.followerGrowthPct}% ({days}d)
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>Avg Reach</span>
                <Eye className="size-4 text-blue-500" />
              </div>
              <div className="text-2xl font-bold text-foreground tabular-nums">
                {primary.reach.toLocaleString()}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Impressions: {primary.impressions.toLocaleString()}
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>Engagement Rate</span>
                <TrendingUp className="size-4 text-green-500" />
              </div>
              <div className="text-2xl font-bold text-foreground tabular-nums">
                {primary.engagementRate}%
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">Across connected channels</div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>Avg Views</span>
                <BarChart3 className="size-4 text-purple-500" />
              </div>
              <div className="text-2xl font-bold text-foreground tabular-nums">
                {primary.avgViews.toLocaleString()}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">Per published post</div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-4 col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>Best Post Time</span>
                <Clock className="size-4 text-amber-500" />
              </div>
              <div className="text-xl font-bold text-foreground">{primary.bestPostingTime}</div>
              <div className="text-xs text-muted-foreground mt-0.5">Peak audience activity</div>
            </div>
          </div>

          {/* Side-by-side comparison banner */}
          {comparison && (
            <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 grid sm:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-muted-foreground block">Comparison</span>
                <span className="font-bold text-foreground">{primary.creatorName} vs {comparison.creatorName}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Followers</span>
                <span className="font-bold text-foreground">
                  {primary.followers.toLocaleString()} vs {comparison.followers.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Engagement Rate</span>
                <span className="font-bold text-foreground">
                  {primary.engagementRate}% vs {comparison.engagementRate}%
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Avg Views</span>
                <span className="font-bold text-foreground">
                  {primary.avgViews.toLocaleString()} vs {comparison.avgViews.toLocaleString()}
                </span>
              </div>
            </div>
          )}

          {/* Charts Row 1: Growth Line + Platform Bar */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-border/70 bg-card p-5">
              <h2 className="text-sm font-semibold text-foreground mb-4">Follower Growth Over Time</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={mergedGrowthData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="primaryFollowers"
                      name={primary.creatorName}
                      stroke="#6366f1"
                      strokeWidth={2.5}
                      dot={false}
                    />
                    {comparison && (
                      <Line
                        type="monotone"
                        dataKey="compareFollowers"
                        name={comparison.creatorName}
                        stroke="#10b981"
                        strokeWidth={2.5}
                        dot={false}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-5">
              <h2 className="text-sm font-semibold text-foreground mb-4">Platform Comparison (Followers)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={primary.platformComparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                    <XAxis dataKey="platform" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="followers" fill="#6366f1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Charts Row 2: Demographics Donut + Best Time Heatmap */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-border/70 bg-card p-5">
              <h2 className="text-sm font-semibold text-foreground mb-4">Audience Age Split</h2>
              <div className="grid sm:grid-cols-2 items-center gap-4">
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={primary.demographics.ageGroups}
                        dataKey="pct"
                        nameKey="label"
                        innerRadius={48}
                        outerRadius={76}
                        paddingAngle={4}
                      >
                        {primary.demographics.ageGroups.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {primary.demographics.ageGroups.map((g, i) => (
                    <div key={g.label} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2">
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                        {g.label}
                      </span>
                      <span className="font-semibold text-foreground">{g.pct}%</span>
                    </div>
                  ))}
                  <div className="pt-2 border-t border-border/50 space-y-1">
                    {primary.demographics.topCountries.slice(0, 3).map((c) => (
                      <div key={c.country} className="flex justify-between text-[11px] text-muted-foreground">
                        <span>{c.country}</span>
                        <span>{c.pct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-5">
              <h2 className="text-sm font-semibold text-foreground mb-4">Best Time to Post Heatmap</h2>
              <div className="space-y-2">
                <div className="grid grid-cols-[44px_repeat(6,1fr)] gap-1.5 text-[10px] text-muted-foreground text-center">
                  <div />
                  {TIME_SLOTS.map((t) => <div key={t}>{t}</div>)}
                </div>
                {primary.heatmap.map((row) => (
                  <div key={row.day} className="grid grid-cols-[44px_repeat(6,1fr)] gap-1.5 items-center">
                    <span className="text-xs font-medium text-muted-foreground">{row.day}</span>
                    {row.slots.map((val, idx) => (
                      <div
                        key={idx}
                        title={`${row.day} ${TIME_SLOTS[idx]}: ${val}% activity`}
                        className="h-7 rounded-md flex items-center justify-center text-[10px] font-semibold text-white"
                        style={{
                          backgroundColor: `rgba(99, 102, 241, ${Math.max(0.2, val / 100)})`,
                        }}
                      >
                        {val}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Posts */}
          <div className="rounded-2xl border border-border/70 bg-card p-5">
            <h2 className="text-sm font-semibold text-foreground mb-3">Top Performing Posts</h2>
            {primary.topPosts.length === 0 ? (
              <p className="text-xs text-muted-foreground">No post breakdown recorded yet.</p>
            ) : (
              <div className="divide-y divide-border/50">
                {primary.topPosts.map((tp, i) => (
                  <div key={i} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-foreground">{tp.title}</p>
                      <p className="text-muted-foreground">{tp.platform}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-foreground tabular-nums">{tp.views.toLocaleString()} views</p>
                      <p className="text-green-500 font-medium">{tp.engagement} eng.</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
