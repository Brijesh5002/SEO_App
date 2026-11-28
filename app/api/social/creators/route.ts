import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, getActiveUserId } from "@/lib/social/auth";
import { prisma } from "@/lib/prisma";
import { creatorSchema } from "@/lib/social/validators";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const userId = await getActiveUserId((session?.user as { id?: string } | undefined)?.id);
    const rows = await prisma.creatorProfile.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
    });

    const creators = rows.map((r) => ({
      id: r.id,
      name: r.name,
      handle: r.handle,
      avatarUrl: r.avatarUrl,
      niche: r.niche,
      platforms: (() => {
        try { return JSON.parse(r.platforms); } catch { return []; }
      })(),
    }));

    return NextResponse.json(creators);
  } catch (err) {
    console.error("[Cadence Creators GET]", err);
    return NextResponse.json({ error: "Failed to load creators" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = await getActiveUserId((session?.user as { id?: string } | undefined)?.id);
    const body = await req.json();
    const parsed = creatorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
    }

    const created = await prisma.creatorProfile.create({
      data: {
        userId,
        name: parsed.data.name,
        handle: parsed.data.handle,
        avatarUrl: parsed.data.avatarUrl || null,
        niche: parsed.data.niche,
        platforms: JSON.stringify(parsed.data.platforms),
      },
    });

    return NextResponse.json({
      ...created,
      platforms: parsed.data.platforms,
    });
  } catch (err) {
    console.error("[Cadence Creators POST]", err);
    return NextResponse.json({ error: "Failed to create creator" }, { status: 500 });
  }
}
