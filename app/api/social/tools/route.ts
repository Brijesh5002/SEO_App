import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, getActiveUserId } from "@/lib/social/auth";
import { prisma } from "@/lib/prisma";
import { customToolSchema } from "@/lib/social/validators";

export const dynamic = "force-dynamic";

const DEFAULT_TOOLS = [
  { key: "buffer", name: "Buffer", category: "Scheduling", description: "Clean queue scheduling and link-in-bio publishing for small teams.", url: "https://buffer.com/", isFavorite: true },
  { key: "hootsuite", name: "Hootsuite", category: "Scheduling", description: "Enterprise multi-network social inbox, streams, and scheduling.", url: "https://www.hootsuite.com/", isFavorite: false },
  { key: "later", name: "Later", category: "Scheduling", description: "Visual Instagram & TikTok grid planner with auto-publishing.", url: "https://later.com/", isFavorite: false },
  { key: "metricool", name: "Metricool", category: "Scheduling", description: "All-in-one scheduler, competitor tracker, and ad manager.", url: "https://metricool.com/", isFavorite: false },
  { key: "canva", name: "Canva", category: "Design", description: "Fast social templates, carousels, thumbnails, and brand kits.", url: "https://www.canva.com/", isFavorite: true },
  { key: "adobe-express", name: "Adobe Express", category: "Design", description: "Quick flyers, Reels covers, and AI generative fills.", url: "https://www.adobe.com/express/", isFavorite: false },
  { key: "figma", name: "Figma", category: "Design", description: "Collaborative design systems for reusable carousel & post templates.", url: "https://www.figma.com/", isFavorite: false },
  { key: "davinci", name: "DaVinci Resolve", category: "Video", description: "Pro color grading, editing, and audio mastering for YouTube.", url: "https://www.blackmagicdesign.com/products/davinciresolve", isFavorite: false },
  { key: "capcut", name: "CapCut", category: "Video", description: "Fast auto-captions, trendy cuts, and short-form vertical editing.", url: "https://www.capcut.com/", isFavorite: true },
  { key: "ga4", name: "Google Analytics", category: "Analytics", description: "Track referral traffic, UTM campaigns, and social conversions.", url: "https://analytics.google.com/", isFavorite: false },
  { key: "socialblade", name: "Social Blade", category: "Analytics", description: "Public creator follower velocity and channel ranking benchmarks.", url: "https://socialblade.com/", isFavorite: false },
  { key: "hashtagify", name: "Hashtagify", category: "Hashtags & SEO", description: "Discover related hashtag popularity and weekly reach trends.", url: "https://hashtagify.me/", isFavorite: false },
  { key: "vidiq", name: "vidIQ", category: "Hashtags & SEO", description: "YouTube keyword scores, title ideas, and competitor velocity.", url: "https://vidiq.com/", isFavorite: false },
  { key: "tubebuddy", name: "TubeBuddy", category: "Hashtags & SEO", description: "YouTube A/B thumbnail testing and bulk tag optimization.", url: "https://www.tubebuddy.com/", isFavorite: false },
  { key: "chatgpt", name: "ChatGPT", category: "Caption & AI", description: "Brainstorm hooks, script outlines, and platform-specific captions.", url: "https://chatgpt.com/", isFavorite: true },
  { key: "claude", name: "Claude", category: "Caption & AI", description: "Long-form storytelling, tone matching, and newsletter repurposing.", url: "https://claude.ai/", isFavorite: false },
  { key: "linktree", name: "Linktree", category: "Link-in-bio", description: "Classic multi-link landing page with click analytics.", url: "https://linktr.ee/", isFavorite: false },
  { key: "beacons", name: "Beacons", category: "Link-in-bio", description: "Creator media kits, link-in-bio store, and email capture.", url: "https://beacons.ai/", isFavorite: false },
];

async function ensureTools(userId: string) {
  const existing = await prisma.toolPreference.findMany({ where: { userId } });
  if (existing.length > 0) return existing;

  await prisma.toolPreference.createMany({
    data: DEFAULT_TOOLS.map((t) => ({
      userId,
      key: t.key,
      name: t.name,
      category: t.category,
      description: t.description,
      url: t.url,
      isFavorite: t.isFavorite,
      isCustom: false,
    })),
  });

  return prisma.toolPreference.findMany({ where: { userId } });
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const userId = await getActiveUserId((session?.user as { id?: string } | undefined)?.id);
    const items = await ensureTools(userId);
    return NextResponse.json(items);
  } catch (err) {
    console.error("[Cadence Tools GET]", err);
    return NextResponse.json({ error: "Failed to load tools" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = await getActiveUserId((session?.user as { id?: string } | undefined)?.id);
    const body = await req.json();
    const parsed = customToolSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid tool" }, { status: 400 });
    }

    const created = await prisma.toolPreference.create({
      data: {
        userId,
        key: `custom-${Date.now()}`,
        name: parsed.data.name,
        category: parsed.data.category,
        description: parsed.data.description,
        url: parsed.data.url,
        isFavorite: true,
        isCustom: true,
      },
    });
    return NextResponse.json(created);
  } catch (err) {
    console.error("[Cadence Tools POST]", err);
    return NextResponse.json({ error: "Failed to add custom tool" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.id || typeof body.isFavorite !== "boolean") {
      return NextResponse.json({ error: "id and isFavorite required" }, { status: 400 });
    }
    const updated = await prisma.toolPreference.update({
      where: { id: body.id },
      data: { isFavorite: body.isFavorite },
    });
    return NextResponse.json(updated);
  } catch (err) {
    console.error("[Cadence Tools PATCH]", err);
    return NextResponse.json({ error: "Failed to update tool" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    await prisma.toolPreference.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[Cadence Tools DELETE]", err);
    return NextResponse.json({ error: "Failed to delete tool" }, { status: 500 });
  }
}
