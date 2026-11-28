// lib/social/providers/analytics.ts
// Official-API-safe AnalyticsProvider abstraction backed by Prisma SQLite snapshots.

import { prisma } from "@/lib/prisma";

export interface CreatorAnalyticsSummary {
  creatorId: string;
  creatorName: string;
  handle: string;
  niche: string;
  isDemo: boolean;
  followers: number;
  followerGrowthPct: number;
  reach: number;
  impressions: number;
  engagementRate: number;
  avgViews: number;
  bestPostingTime: string;
  timeSeries: Array<{
    date: string;
    followers: number;
    reach: number;
    impressions: number;
    engagementRate: number;
  }>;
  platformComparison: Array<{
    platform: string;
    followers: number;
    engagementRate: number;
    avgViews: number;
  }>;
  demographics: {
    ageGroups: Array<{ label: string; pct: number }>;
    topCountries: Array<{ country: string; pct: number }>;
  };
  topPosts: Array<{
    title: string;
    platform: string;
    views: number;
    engagement: string;
  }>;
  heatmap: Array<{
    day: string;
    slots: number[]; // 6 time buckets (6am, 9am, 12pm, 3pm, 6pm, 9pm)
  }>;
}

export interface AnalyticsProvider {
  readonly name: string;
  readonly isDemo: boolean;
  getCreatorAnalytics(creatorId: string, days: number): Promise<CreatorAnalyticsSummary | null>;
}

const DEFAULT_HEATMAP = [
  { day: "Mon", slots: [28, 52, 68, 60, 78, 45] },
  { day: "Tue", slots: [34, 61, 74, 65, 86, 54] },
  { day: "Wed", slots: [31, 58, 82, 71, 91, 62] },
  { day: "Thu", slots: [36, 64, 79, 74, 95, 68] },
  { day: "Fri", slots: [29, 55, 72, 68, 84, 72] },
  { day: "Sat", slots: [42, 67, 76, 69, 74, 65] },
  { day: "Sun", slots: [38, 59, 71, 66, 81, 58] },
];

export class MockAnalyticsProvider implements AnalyticsProvider {
  readonly name = "MockAnalyticsProvider";
  readonly isDemo = true;

  async getCreatorAnalytics(creatorId: string, days: number = 14): Promise<CreatorAnalyticsSummary | null> {
    const creator = await prisma.creatorProfile.findUnique({ where: { id: creatorId } });
    if (!creator) return null;

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const snapshots = await prisma.analyticsSnapshot.findMany({
      where: { creatorId, date: { gte: cutoff } },
      orderBy: { date: "asc" },
    });

    const platforms: string[] = (() => {
      try { return JSON.parse(creator.platforms); } catch { return ["YouTube", "Instagram"]; }
    })();

    if (snapshots.length === 0) {
      return {
        creatorId: creator.id,
        creatorName: creator.name,
        handle: creator.handle,
        niche: creator.niche,
        isDemo: true,
        followers: 12400,
        followerGrowthPct: 4.2,
        reach: 8400,
        impressions: 11900,
        engagementRate: 4.1,
        avgViews: 3200,
        bestPostingTime: "Thu 6:00 PM",
        timeSeries: [],
        platformComparison: platforms.map((p, idx) => ({
          platform: p,
          followers: 4200 + idx * 1800,
          engagementRate: Number((3.6 + idx * 0.4).toFixed(1)),
          avgViews: 1900 + idx * 700,
        })),
        demographics: {
          ageGroups: [
            { label: "18-24", pct: 26 },
            { label: "25-34", pct: 45 },
            { label: "35-44", pct: 20 },
            { label: "45+", pct: 9 },
          ],
          topCountries: [
            { country: "United States", pct: 44 },
            { country: "United Kingdom", pct: 18 },
            { country: "India", pct: 16 },
            { country: "Canada", pct: 12 },
            { country: "Germany", pct: 10 },
          ],
        },
        topPosts: [],
        heatmap: DEFAULT_HEATMAP,
      };
    }

    const first = snapshots[0];
    const latest = snapshots[snapshots.length - 1];
    const followerGrowthPct =
      first.followers > 0
        ? Number((((latest.followers - first.followers) / first.followers) * 100).toFixed(1))
        : 0;

    const avgReach = Math.round(snapshots.reduce((s, r) => s + r.reach, 0) / snapshots.length);
    const avgImp = Math.round(snapshots.reduce((s, r) => s + r.impressions, 0) / snapshots.length);
    const avgEng = Number((snapshots.reduce((s, r) => s + r.engagementRate, 0) / snapshots.length).toFixed(2));
    const avgViews = Math.round(snapshots.reduce((s, r) => s + r.avgViews, 0) / snapshots.length);

    const demographics = (() => {
      try { return JSON.parse(latest.demographics); } catch {
        return { ageGroups: [], topCountries: [] };
      }
    })();

    const topPosts = (() => {
      try { return JSON.parse(latest.topPosts); } catch { return []; }
    })();

    const platformComparison = platforms.map((p, i) => ({
      platform: p,
      followers: Math.round(latest.followers * (i === 0 ? 0.48 : 0.52 / Math.max(1, platforms.length - 1))),
      engagementRate: Number((avgEng + (i % 2 === 0 ? 0.6 : -0.4)).toFixed(1)),
      avgViews: Math.round(avgViews * (i === 0 ? 1.15 : 0.72)),
    }));

    return {
      creatorId: creator.id,
      creatorName: creator.name,
      handle: creator.handle,
      niche: creator.niche,
      isDemo: true,
      followers: latest.followers,
      followerGrowthPct,
      reach: avgReach,
      impressions: avgImp,
      engagementRate: avgEng,
      avgViews,
      bestPostingTime: "Thu 6:00 PM",
      timeSeries: snapshots.map((s) => ({
        date: s.date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        followers: s.followers,
        reach: s.reach,
        impressions: s.impressions,
        engagementRate: s.engagementRate,
      })),
      platformComparison,
      demographics,
      topPosts,
      heatmap: DEFAULT_HEATMAP,
    };
  }
}

export function getAnalyticsProvider(): AnalyticsProvider {
  return new MockAnalyticsProvider();
}
