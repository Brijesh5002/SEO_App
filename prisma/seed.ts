import { PrismaClient } from "@prisma/client";
import crypto from "crypto";

const prisma = new PrismaClient();

function hashPassword(pw: string) {
  return crypto.createHash("sha256").update(pw).digest("hex");
}

async function main() {
  // 1. Demo User
  const user = await prisma.user.upsert({
    where: { email: "demo@cadence.app" },
    update: {},
    create: {
      email: "demo@cadence.app",
      name: "Alex Morgan",
      passwordHash: hashPassword("cadence123"),
    },
  });

  // 2. Creator Profiles (3 realistic client accounts)
  const existingCreators = await prisma.creatorProfile.findMany({ where: { userId: user.id } });
  let creators = existingCreators;
  if (existingCreators.length === 0) {
    const c1 = await prisma.creatorProfile.create({
      data: {
        userId: user.id,
        name: "Maya Lin",
        handle: "@mayalin.tech",
        niche: "Tech & AI",
        platforms: JSON.stringify(["YouTube", "X", "LinkedIn", "Instagram"]),
      },
    });
    const c2 = await prisma.creatorProfile.create({
      data: {
        userId: user.id,
        name: "Liam Rivera",
        handle: "@liamfit",
        niche: "Fitness & Lifestyle",
        platforms: JSON.stringify(["Instagram", "TikTok", "YouTube"]),
      },
    });
    const c3 = await prisma.creatorProfile.create({
      data: {
        userId: user.id,
        name: "Aria Vance",
        handle: "@ariabuilds",
        niche: "SaaS & Design",
        platforms: JSON.stringify(["LinkedIn", "X", "Threads", "YouTube"]),
      },
    });
    creators = [c1, c2, c3];
  }

  // 3. Scheduled Posts (across today & next 7 days)
  const existingPosts = await prisma.scheduledPost.count({ where: { creatorId: { in: creators.map((c) => c.id) } } });
  if (existingPosts === 0 && creators.length >= 3) {
    const now = new Date();
    const dayOffset = (days: number, hour: number) => {
      const d = new Date(now);
      d.setDate(d.getDate() + days);
      d.setHours(hour, 0, 0, 0);
      return d;
    };

    await prisma.scheduledPost.createMany({
      data: [
        {
          creatorId: creators[0].id,
          title: "AI Agents Workflow Breakdown",
          caption: "How I automate 80% of weekly research with 3 lightweight tools.",
          platforms: JSON.stringify(["YouTube", "LinkedIn"]),
          hashtags: JSON.stringify(["#AIWorkflow", "#Productivity", "#TechCreator"]),
          mediaPlaceholder: "16:9 Thumbnail + 8m Video",
          status: "SCHEDULED",
          scheduledAt: dayOffset(0, 14),
        },
        {
          creatorId: creators[1].id,
          title: "15-Min Morning Mobility Flow",
          caption: "Save this routine for busy weekday mornings.",
          platforms: JSON.stringify(["Instagram", "TikTok"]),
          hashtags: JSON.stringify(["#MorningRoutine", "#Mobility", "#FitnessTips"]),
          mediaPlaceholder: "9:16 Vertical Reel (42s)",
          status: "SCHEDULED",
          scheduledAt: dayOffset(0, 18),
        },
        {
          creatorId: creators[2].id,
          title: "SaaS Pricing Page Tear-Down",
          caption: "5 conversion leaks I spotted across 20 B2B pricing pages.",
          platforms: JSON.stringify(["X", "LinkedIn"]),
          hashtags: JSON.stringify(["#SaaS", "#ProductDesign", "#Conversion"]),
          mediaPlaceholder: "6-Slide Carousel PDF",
          status: "DRAFT",
          scheduledAt: dayOffset(1, 11),
        },
        {
          creatorId: creators[0].id,
          title: "Local LLM Hardware Guide 2026",
          caption: "Testing RAM bandwidth vs tokens/sec on consumer setups.",
          platforms: JSON.stringify(["YouTube", "X"]),
          hashtags: JSON.stringify(["#LocalAI", "#Hardware", "#Benchmark"]),
          mediaPlaceholder: "Benchmark Chart Pack",
          status: "IDEA",
          scheduledAt: dayOffset(3, 16),
        },
        {
          creatorId: creators[1].id,
          title: "High-Protein Meal Prep Under $5",
          caption: "Full macros and grocery list in the caption.",
          platforms: JSON.stringify(["TikTok", "Instagram"]),
          hashtags: JSON.stringify(["#MealPrep", "#BudgetFitness", "#Macros"]),
          mediaPlaceholder: "9:16 Step-by-Step Reel",
          status: "SCHEDULED",
          scheduledAt: dayOffset(4, 12),
        },
        {
          creatorId: creators[2].id,
          title: "Design System Tokens Checklist",
          caption: "Clean semantic tokens that scale from MVP to enterprise.",
          platforms: JSON.stringify(["LinkedIn", "Threads"]),
          hashtags: JSON.stringify(["#DesignSystems", "#Figma", "#UIUX"]),
          mediaPlaceholder: "Figma Token Cheat Sheet",
          status: "POSTED",
          scheduledAt: dayOffset(-1, 10),
        },
      ],
    });
  }

  // 4. Saved Trends
  const existingTrends = await prisma.savedTrend.count({ where: { userId: user.id } });
  if (existingTrends === 0) {
    await prisma.savedTrend.createMany({
      data: [
        {
          userId: user.id,
          platform: "YouTube",
          title: "Zero-to-One AI Micro-SaaS Builds",
          category: "Tech",
          country: "US",
          growthPct: 184,
          volume: "420K",
          format: "Long-form Tutorial",
        },
        {
          userId: user.id,
          platform: "TikTok",
          title: "Silent Desk Reset ASMR",
          category: "Lifestyle",
          country: "US",
          growthPct: 240,
          volume: "1.9M",
          format: "Short-form Sound",
        },
      ],
    });
  }

  // 5. Analytics Snapshots (14 days per creator for rich charts)
  const existingSnaps = await prisma.analyticsSnapshot.count();
  if (existingSnaps === 0) {
    const baseStats = [
      { idx: 0, baseFollowers: 142000, reach: 68000, eng: 4.8, views: 29400, platform: "YouTube" },
      { idx: 1, baseFollowers: 218500, reach: 112000, eng: 6.2, views: 48200, platform: "Instagram" },
      { idx: 2, baseFollowers: 89400, reach: 41500, eng: 3.9, views: 14800, platform: "LinkedIn" },
    ];
    const rows = [];
    const now = new Date();
    for (const cfg of baseStats) {
      const creator = creators[cfg.idx];
      if (!creator) continue;
      for (let d = 13; d >= 0; d--) {
        const dt = new Date(now);
        dt.setDate(dt.getDate() - d);
        dt.setHours(12, 0, 0, 0);
        const growthFactor = (13 - d) * 320;
        const variance = ((d * 17) % 11) - 5;
        rows.push({
          creatorId: creator.id,
          platform: cfg.platform,
          date: dt,
          followers: cfg.baseFollowers + growthFactor,
          reach: cfg.reach + variance * 1200,
          impressions: Math.round((cfg.reach + variance * 1200) * 1.42),
          engagementRate: Number((cfg.eng + variance * 0.08).toFixed(2)),
          avgViews: cfg.views + variance * 450,
          demographics: JSON.stringify({
            ageGroups: [
              { label: "18-24", pct: 28 },
              { label: "25-34", pct: 44 },
              { label: "35-44", pct: 19 },
              { label: "45+", pct: 9 },
            ],
            topCountries: [
              { country: "United States", pct: 46 },
              { country: "United Kingdom", pct: 16 },
              { country: "Canada", pct: 12 },
              { country: "India", pct: 14 },
              { country: "Germany", pct: 12 },
            ],
          }),
          topPosts: JSON.stringify([
            { title: "Breakdown: 5 Hooks That Doubled Watch Time", platform: cfg.platform, views: cfg.views * 2, engagement: `${(cfg.eng + 1.4).toFixed(1)}%` },
            { title: "Behind the Scenes: Weekly Production System", platform: cfg.platform, views: Math.round(cfg.views * 1.6), engagement: `${(cfg.eng + 0.8).toFixed(1)}%` },
            { title: "Q&A: Tools, Gear & Automation Stack", platform: cfg.platform, views: Math.round(cfg.views * 1.3), engagement: `${cfg.eng.toFixed(1)}%` },
          ]),
        });
      }
    }
    await prisma.analyticsSnapshot.createMany({ data: rows });
  }

  console.log("Cadence SQLite database seeded cleanly.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
