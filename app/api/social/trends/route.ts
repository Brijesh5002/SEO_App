import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, getActiveUserId } from "@/lib/social/auth";
import { prisma } from "@/lib/prisma";
import { getTrendProvider } from "@/lib/social/providers/trends";
import { savedTrendSchema } from "@/lib/social/validators";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = await getActiveUserId((session?.user as { id?: string } | undefined)?.id);
    const sp = req.nextUrl.searchParams;

    const provider = getTrendProvider();
    const trends = await provider.getTrends({
      platform: sp.get("platform") || undefined,
      country: sp.get("country") || undefined,
      category: sp.get("category") || undefined,
      timeRange: (sp.get("timeRange") as "24h" | "7d" | "30d") || undefined,
      search: sp.get("search") || undefined,
    });

    const saved = await prisma.savedTrend.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      provider: provider.name,
      isDemo: provider.isDemo,
      trends,
      saved,
    });
  } catch (err) {
    console.error("[Cadence Trends GET]", err);
    return NextResponse.json({ error: "Failed to fetch trends" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = await getActiveUserId((session?.user as { id?: string } | undefined)?.id);
    const body = await req.json();
    const parsed = savedTrendSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid trend payload" }, { status: 400 });
    }

    const created = await prisma.savedTrend.create({
      data: {
        userId,
        ...parsed.data,
      },
    });
    return NextResponse.json(created);
  } catch (err) {
    console.error("[Cadence Trends POST]", err);
    return NextResponse.json({ error: "Failed to save trend" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    await prisma.savedTrend.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[Cadence Trends DELETE]", err);
    return NextResponse.json({ error: "Failed to delete saved trend" }, { status: 500 });
  }
}
