import { NextRequest, NextResponse } from "next/server";
import { getAnalyticsProvider } from "@/lib/social/providers/analytics";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const creatorId = req.nextUrl.searchParams.get("creatorId");
    const compareId = req.nextUrl.searchParams.get("compareId");
    const days = Number(req.nextUrl.searchParams.get("days") || "14");

    if (!creatorId) {
      return NextResponse.json({ error: "creatorId is required" }, { status: 400 });
    }

    const provider = getAnalyticsProvider();
    const primary = await provider.getCreatorAnalytics(creatorId, days);
    const comparison = compareId && compareId !== "none"
      ? await provider.getCreatorAnalytics(compareId, days)
      : null;

    return NextResponse.json({
      provider: provider.name,
      isDemo: provider.isDemo,
      primary,
      comparison,
    });
  } catch (err) {
    console.error("[Cadence Analytics GET]", err);
    return NextResponse.json({ error: "Failed to load analytics" }, { status: 500 });
  }
}

/**
 * CSV import endpoint: accepts parsed CSV rows (date, platform, followers, reach, impressions, engagementRate, avgViews)
 * and persists them into AnalyticsSnapshot for the selected creator.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { creatorId, rows } = body as {
      creatorId?: string;
      rows?: Array<{
        date: string;
        platform?: string;
        followers: number;
        reach: number;
        impressions?: number;
        engagementRate: number;
        avgViews?: number;
      }>;
    };

    if (!creatorId || !Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: "creatorId and non-empty rows are required" }, { status: 400 });
    }

    const defaultDemo = JSON.stringify({
      ageGroups: [
        { label: "18-24", pct: 25 },
        { label: "25-34", pct: 45 },
        { label: "35-44", pct: 20 },
        { label: "45+", pct: 10 },
      ],
      topCountries: [{ country: "Imported CSV", pct: 100 }],
    });

    await prisma.analyticsSnapshot.createMany({
      data: rows.map((r) => ({
        creatorId,
        platform: r.platform || "Imported",
        date: new Date(r.date || Date.now()),
        followers: Number(r.followers) || 0,
        reach: Number(r.reach) || 0,
        impressions: Number(r.impressions || Math.round((Number(r.reach) || 0) * 1.3)),
        engagementRate: Number(r.engagementRate) || 0,
        avgViews: Number(r.avgViews) || 0,
        demographics: defaultDemo,
        topPosts: JSON.stringify([]),
      })),
    });

    return NextResponse.json({ ok: true, imported: rows.length });
  } catch (err) {
    console.error("[Cadence Analytics POST]", err);
    return NextResponse.json({ error: "Failed to import analytics CSV" }, { status: 500 });
  }
}
