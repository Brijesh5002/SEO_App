import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, getActiveUserId } from "@/lib/social/auth";
import { prisma } from "@/lib/prisma";
import { postSchema } from "@/lib/social/validators";

export const dynamic = "force-dynamic";

function serializePost(p: {
  id: string;
  creatorId: string;
  title: string;
  caption: string;
  platforms: string;
  hashtags: string;
  mediaPlaceholder: string | null;
  status: string;
  scheduledAt: Date;
  creator?: { name: string; handle: string };
}) {
  return {
    id: p.id,
    creatorId: p.creatorId,
    creatorName: p.creator?.name ?? "Creator",
    creatorHandle: p.creator?.handle ?? "",
    title: p.title,
    caption: p.caption,
    platforms: (() => { try { return JSON.parse(p.platforms); } catch { return []; } })(),
    hashtags: (() => { try { return JSON.parse(p.hashtags); } catch { return []; } })(),
    mediaPlaceholder: p.mediaPlaceholder,
    status: p.status,
    scheduledAt: p.scheduledAt.toISOString(),
  };
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = await getActiveUserId((session?.user as { id?: string } | undefined)?.id);
    const creatorId = req.nextUrl.searchParams.get("creatorId");

    const creators = await prisma.creatorProfile.findMany({ where: { userId }, select: { id: true } });
    const allowedIds = creators.map((c) => c.id);

    const rows = await prisma.scheduledPost.findMany({
      where: {
        creatorId: creatorId && creatorId !== "all" ? creatorId : { in: allowedIds },
      },
      include: { creator: { select: { name: true, handle: true } } },
      orderBy: { scheduledAt: "asc" },
    });

    return NextResponse.json(rows.map(serializePost));
  } catch (err) {
    console.error("[Cadence Posts GET]", err);
    return NextResponse.json({ error: "Failed to load posts" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = postSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid post data" }, { status: 400 });
    }

    const created = await prisma.scheduledPost.create({
      data: {
        creatorId: parsed.data.creatorId,
        title: parsed.data.title,
        caption: parsed.data.caption,
        platforms: JSON.stringify(parsed.data.platforms),
        hashtags: JSON.stringify(parsed.data.hashtags),
        mediaPlaceholder: parsed.data.mediaPlaceholder || null,
        status: parsed.data.status,
        scheduledAt: new Date(parsed.data.scheduledAt),
      },
      include: { creator: { select: { name: true, handle: true } } },
    });

    return NextResponse.json(serializePost(created));
  } catch (err) {
    console.error("[Cadence Posts POST]", err);
    return NextResponse.json({ error: "Failed to create post" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, scheduledAt, status, title, caption, platforms, hashtags, mediaPlaceholder, creatorId } = body;
    if (!id) return NextResponse.json({ error: "Post id is required" }, { status: 400 });

    const updated = await prisma.scheduledPost.update({
      where: { id },
      data: {
        ...(scheduledAt ? { scheduledAt: new Date(scheduledAt) } : {}),
        ...(status ? { status } : {}),
        ...(title ? { title } : {}),
        ...(caption !== undefined ? { caption } : {}),
        ...(platforms ? { platforms: JSON.stringify(platforms) } : {}),
        ...(hashtags ? { hashtags: JSON.stringify(hashtags) } : {}),
        ...(mediaPlaceholder !== undefined ? { mediaPlaceholder } : {}),
        ...(creatorId ? { creatorId } : {}),
      },
      include: { creator: { select: { name: true, handle: true } } },
    });

    return NextResponse.json(serializePost(updated));
  } catch (err) {
    console.error("[Cadence Posts PATCH]", err);
    return NextResponse.json({ error: "Failed to update post" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Post id is required" }, { status: 400 });
    await prisma.scheduledPost.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[Cadence Posts DELETE]", err);
    return NextResponse.json({ error: "Failed to delete post" }, { status: 500 });
  }
}
