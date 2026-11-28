import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, getActiveUserId } from "@/lib/social/auth";
import { prisma } from "@/lib/prisma";
import { customLauncherSchema } from "@/lib/social/validators";

export const dynamic = "force-dynamic";

const DEFAULT_LAUNCHER_PLATFORMS = [
  { key: "instagram", name: "Instagram", url: "https://www.instagram.com/", category: "Creator Studio", isPinned: true, sortOrder: 0 },
  { key: "youtube-studio", name: "YouTube Studio", url: "https://studio.youtube.com/", category: "Video Studio", isPinned: true, sortOrder: 1 },
  { key: "x", name: "X (Twitter)", url: "https://x.com/home", category: "Microblogging", isPinned: true, sortOrder: 2 },
  { key: "linkedin", name: "LinkedIn", url: "https://www.linkedin.com/feed/", category: "Professional", isPinned: false, sortOrder: 3 },
  { key: "facebook", name: "Facebook Business", url: "https://business.facebook.com/", category: "Meta Suite", isPinned: false, sortOrder: 4 },
  { key: "tiktok", name: "TikTok Studio", url: "https://www.tiktok.com/tiktokstudio", category: "Short Video", isPinned: false, sortOrder: 5 },
  { key: "pinterest", name: "Pinterest", url: "https://www.pinterest.com/business/hub/", category: "Visual Discovery", isPinned: false, sortOrder: 6 },
  { key: "threads", name: "Threads", url: "https://www.threads.net/", category: "Conversation", isPinned: false, sortOrder: 7 },
  { key: "whatsapp", name: "WhatsApp Business", url: "https://business.whatsapp.com/", category: "Messaging", isPinned: false, sortOrder: 8 },
  { key: "telegram", name: "Telegram Web", url: "https://web.telegram.org/", category: "Channels", isPinned: false, sortOrder: 9 },
];

async function ensureDefaults(userId: string) {
  const existing = await prisma.launcherItem.findMany({
    where: { userId },
    orderBy: { sortOrder: "asc" },
  });
  if (existing.length > 0) return existing;

  await prisma.launcherItem.createMany({
    data: DEFAULT_LAUNCHER_PLATFORMS.map((p) => ({
      userId,
      key: p.key,
      name: p.name,
      url: p.url,
      category: p.category,
      isPinned: p.isPinned,
      isCustom: false,
      sortOrder: p.sortOrder,
    })),
  });

  return prisma.launcherItem.findMany({
    where: { userId },
    orderBy: { sortOrder: "asc" },
  });
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const userId = await getActiveUserId((session?.user as { id?: string } | undefined)?.id);
    const items = await ensureDefaults(userId);
    return NextResponse.json(items);
  } catch (err) {
    console.error("[Cadence Launcher GET]", err);
    return NextResponse.json({ error: "Failed to load launcher" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = await getActiveUserId((session?.user as { id?: string } | undefined)?.id);
    const body = await req.json();
    const parsed = customLauncherSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid link" }, { status: 400 });
    }

    const count = await prisma.launcherItem.count({ where: { userId } });
    const created = await prisma.launcherItem.create({
      data: {
        userId,
        key: `custom-${Date.now()}`,
        name: parsed.data.name,
        url: parsed.data.url,
        category: parsed.data.category,
        isPinned: true,
        isCustom: true,
        sortOrder: count,
      },
    });
    return NextResponse.json(created);
  } catch (err) {
    console.error("[Cadence Launcher POST]", err);
    return NextResponse.json({ error: "Failed to add custom link" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    if (Array.isArray(body.orderedIds)) {
      await Promise.all(
        body.orderedIds.map((id: string, index: number) =>
          prisma.launcherItem.update({ where: { id }, data: { sortOrder: index } })
        )
      );
      return NextResponse.json({ ok: true });
    }

    if (body.id && typeof body.isPinned === "boolean") {
      const updated = await prisma.launcherItem.update({
        where: { id: body.id },
        data: { isPinned: body.isPinned },
      });
      return NextResponse.json(updated);
    }

    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  } catch (err) {
    console.error("[Cadence Launcher PUT]", err);
    return NextResponse.json({ error: "Failed to update launcher" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    await prisma.launcherItem.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[Cadence Launcher DELETE]", err);
    return NextResponse.json({ error: "Failed to delete link" }, { status: 500 });
  }
}
