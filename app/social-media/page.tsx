"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  CalendarDays,
  TrendingUp,
  Rocket,
  BarChart3,
  Plus,
  Users,
  ArrowRight,
  Flame,
} from "lucide-react";
import { useCadenceStore, CreatorSummary } from "@/lib/social/store";
import { Button } from "@/components/ui/button";

interface PostSummary {
  id: string;
  title: string;
  creatorName: string;
  platforms: string[];
  status: string;
  scheduledAt: string;
}

interface TrendSummary {
  id: string;
  platform: string;
  title: string;
  growthPct: number;
  volume: string;
  format: string;
}

export default function CadenceHomeDashboard() {
  const { activeCreatorId } = useCadenceStore();
  const [creators, setCreators] = useState<CreatorSummary[]>([]);
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [trends, setTrends] = useState<TrendSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetch("/api/social/creators", { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])),
      fetch(`/api/social/posts?creatorId=${encodeURIComponent(activeCreatorId)}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])),
      fetch("/api/social/trends?timeRange=7d", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { trends: [] })),
    ])
      .then(([cData, pData, tData]) => {
        setCreators(cData);
        setPosts(pData);
        setTrends((tData.trends || []).slice(0, 5));
      })
      .finally(() => setLoading(false));
  }, [activeCreatorId]);

  const todayStr = new Date().toDateString();
  const todaysPosts = posts.filter((p) => new Date(p.scheduledAt).toDateString() === todayStr);
  const scheduledCount = posts.filter((p) => p.status === "SCHEDULED").length;

  return (
    <div className="space-y-6">
      {/* Hero + Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">
            Cadence Command Center
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Today&apos;s publishing schedule, top cross-platform trends, and creator performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/social-media/calendar">
            <Button size="sm" className="rounded-xl gap-1.5 text-xs">
              <Plus className="size-3.5" />
              New Post
            </Button>
          </Link>
          <Link href="/social-media/launcher">
            <Button size="sm" variant="outline" className="rounded-xl gap-1.5 text-xs">
              <Rocket className="size-3.5" />
              Open Launcher
            </Button>
          </Link>
          <Link href="/social-media/analytics">
            <Button size="sm" variant="outline" className="rounded-xl gap-1.5 text-xs">
              <BarChart3 className="size-3.5" />
              View Reports
            </Button>
          </Link>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Managed Creators", value: creators.length, icon: Users, color: "text-primary" },
          { label: "Due Today", value: todaysPosts.length, icon: CalendarDays, color: "text-amber-500" },
          { label: "Scheduled Queue", value: scheduledCount, icon: Rocket, color: "text-blue-500" },
          { label: "Top Trends Tracked", value: trends.length, icon: TrendingUp, color: "text-green-500" },
        ].map(({ label, value, icon: Icon, color }) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-border/70 bg-card p-4 shadow-xs"
          >
            <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
              <span>{label}</span>
              <Icon className={`size-4 ${color}`} />
            </div>
            <div className="text-2xl font-bold text-foreground tabular-nums">
              {loading ? "…" : value}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Two-Column Dashboard Grid */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Today's Scheduled Posts */}
        <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <CalendarDays className="size-4 text-primary" />
              Today&apos;s Scheduled Posts
            </h2>
            <Link href="/social-media/calendar" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
              Full Calendar <ArrowRight className="size-3" />
            </Link>
          </div>

          {todaysPosts.length === 0 ? (
            <div className="p-6 rounded-xl bg-muted/30 text-center text-xs text-muted-foreground">
              No posts scheduled for today.{" "}
              <Link href="/social-media/calendar" className="text-primary font-semibold hover:underline">
                Schedule one now
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {todaysPosts.map((p) => (
                <div key={p.id} className="p-3.5 rounded-xl border border-border/60 bg-background/50 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{p.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(p.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {p.platforms.join(", ")} · {p.creatorName}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                    {p.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top 5 Trending Items */}
        <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <TrendingUp className="size-4 text-primary" />
                Top 5 Trending Items
              </h2>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                Demo data
              </span>
            </div>
            <Link href="/social-media/trends" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
              Explore All <ArrowRight className="size-3" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {trends.map((t) => (
              <div key={t.id} className="p-3 rounded-xl border border-border/60 bg-background/50 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-primary">{t.platform} · {t.volume}</span>
                  <p className="text-xs font-semibold text-foreground truncate">{t.title}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-green-500 flex-shrink-0">
                  <Flame className="size-3.5" />+{t.growthPct}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
