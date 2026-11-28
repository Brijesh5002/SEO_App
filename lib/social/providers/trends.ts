// lib/social/providers/trends.ts
// Official-API-safe TrendProvider abstraction with MockTrendProvider default.
// Real APIs (YouTube Data API, Reddit API, Google Trends) plug in via env keys
// without changing any UI code.

export type TrendPlatform =
  | "YouTube"
  | "Instagram"
  | "X"
  | "TikTok"
  | "LinkedIn"
  | "Reddit"
  | "Google Trends";

export interface TrendItem {
  id: string;
  platform: TrendPlatform;
  title: string;
  topicType: "Hashtag" | "Topic" | "Audio/Sound" | "Post Format";
  category: string;
  country: string;
  timeRange: "24h" | "7d" | "30d";
  growthPct: number;
  volume: string;
  format: string;
  sparkline: number[];
  isDemo: boolean;
}

export interface TrendQuery {
  platform?: string;
  country?: string;
  category?: string;
  timeRange?: "24h" | "7d" | "30d";
  search?: string;
}

export interface TrendProvider {
  readonly name: string;
  readonly isDemo: boolean;
  getTrends(query: TrendQuery): Promise<TrendItem[]>;
}

const MOCK_TRENDS: TrendItem[] = [
  {
    id: "yt-1",
    platform: "YouTube",
    title: "Zero-to-One AI Micro-SaaS Builds",
    topicType: "Topic",
    category: "Tech",
    country: "US",
    timeRange: "7d",
    growthPct: 184,
    volume: "420K",
    format: "12–18 min Screen-Share Breakdown",
    sparkline: [22, 28, 35, 44, 62, 79, 96],
    isDemo: true,
  },
  {
    id: "yt-2",
    platform: "YouTube",
    title: "#DeskSetup2026 Minimalist Tours",
    topicType: "Hashtag",
    category: "Tech",
    country: "US",
    timeRange: "24h",
    growthPct: 142,
    volume: "310K",
    format: "4K B-Roll + Gear List",
    sparkline: [18, 24, 29, 39, 51, 66, 84],
    isDemo: true,
  },
  {
    id: "ig-1",
    platform: "Instagram",
    title: "3-Second Hook Carousel Templates",
    topicType: "Post Format",
    category: "Marketing",
    country: "US",
    timeRange: "7d",
    growthPct: 165,
    volume: "890K",
    format: "7-Slide Bold Typography Carousel",
    sparkline: [30, 34, 41, 55, 67, 78, 92],
    isDemo: true,
  },
  {
    id: "ig-2",
    platform: "Instagram",
    title: "Lo-Fi Acoustic Morning Flow",
    topicType: "Audio/Sound",
    category: "Fitness",
    country: "UK",
    timeRange: "24h",
    growthPct: 215,
    volume: "1.2M",
    format: "Reels 15–30s POV",
    sparkline: [14, 22, 33, 49, 71, 88, 99],
    isDemo: true,
  },
  {
    id: "tt-1",
    platform: "TikTok",
    title: "Silent Desk Reset ASMR",
    topicType: "Audio/Sound",
    category: "Lifestyle",
    country: "US",
    timeRange: "24h",
    growthPct: 240,
    volume: "1.9M",
    format: "Split-Screen Clean Audio",
    sparkline: [15, 25, 40, 58, 72, 91, 100],
    isDemo: true,
  },
  {
    id: "tt-2",
    platform: "TikTok",
    title: "What I Eat Under $5/Day",
    topicType: "Topic",
    category: "Fitness",
    country: "CA",
    timeRange: "7d",
    growthPct: 128,
    volume: "760K",
    format: "Fast-Cut Recipe + Macros Overlay",
    sparkline: [25, 31, 36, 48, 54, 68, 77],
    isDemo: true,
  },
  {
    id: "x-1",
    platform: "X",
    title: "Build-in-Public Revenue Dashboards",
    topicType: "Post Format",
    category: "Tech",
    country: "US",
    timeRange: "24h",
    growthPct: 156,
    volume: "540K",
    format: "Screenshot + 5-Bullet Lesson Thread",
    sparkline: [20, 29, 38, 45, 60, 74, 88],
    isDemo: true,
  },
  {
    id: "x-2",
    platform: "X",
    title: "#DesignSystems Token Audits",
    topicType: "Hashtag",
    category: "Fashion",
    country: "UK",
    timeRange: "30d",
    growthPct: 94,
    volume: "210K",
    format: "Before / After UI Comparison",
    sparkline: [32, 35, 39, 44, 52, 59, 67],
    isDemo: true,
  },
  {
    id: "li-1",
    platform: "LinkedIn",
    title: "PDF Cheat-Sheet Document Carousels",
    topicType: "Post Format",
    category: "Marketing",
    country: "US",
    timeRange: "7d",
    growthPct: 172,
    volume: "610K",
    format: "Square 1080x1080 Swipeable PDF",
    sparkline: [24, 30, 42, 53, 66, 80, 94],
    isDemo: true,
  },
  {
    id: "li-2",
    platform: "LinkedIn",
    title: "Founder Hiring Playbooks",
    topicType: "Topic",
    category: "Tech",
    country: "IN",
    timeRange: "30d",
    growthPct: 112,
    volume: "340K",
    format: "Story Hook + Checklist",
    sparkline: [28, 33, 37, 46, 55, 63, 75],
    isDemo: true,
  },
  {
    id: "rd-1",
    platform: "Reddit",
    title: "r/SaaS Honest Post-Mortems",
    topicType: "Topic",
    category: "Tech",
    country: "US",
    timeRange: "7d",
    growthPct: 138,
    volume: "280K",
    format: "Long-form AMA + Transparent Metrics",
    sparkline: [19, 25, 34, 43, 57, 69, 82],
    isDemo: true,
  },
  {
    id: "rd-2",
    platform: "Reddit",
    title: "Handheld Retro Gaming Mods",
    topicType: "Topic",
    category: "Gaming",
    country: "US",
    timeRange: "24h",
    growthPct: 192,
    volume: "470K",
    format: "Photo Gallery + Parts List",
    sparkline: [16, 26, 38, 52, 68, 84, 95],
    isDemo: true,
  },
  {
    id: "gt-1",
    platform: "Google Trends",
    title: "AI Video Captioning Tools",
    topicType: "Topic",
    category: "Tech",
    country: "US",
    timeRange: "24h",
    growthPct: 310,
    volume: "1.4M",
    format: "Search Breakout Query",
    sparkline: [10, 18, 29, 45, 68, 89, 100],
    isDemo: true,
  },
  {
    id: "gt-2",
    platform: "Google Trends",
    title: "Capsule Wardrobe Summer 2026",
    topicType: "Topic",
    category: "Fashion",
    country: "UK",
    timeRange: "30d",
    growthPct: 145,
    volume: "520K",
    format: "Seasonal Rising Query",
    sparkline: [21, 27, 35, 48, 61, 75, 86],
    isDemo: true,
  },
  {
    id: "gt-3",
    platform: "Google Trends",
    title: "Premier League Tactical Analysis",
    topicType: "Topic",
    category: "Sports",
    country: "UK",
    timeRange: "7d",
    growthPct: 168,
    volume: "950K",
    format: "Matchday Breakdown",
    sparkline: [22, 31, 45, 58, 64, 81, 93],
    isDemo: true,
  },
];

export class MockTrendProvider implements TrendProvider {
  readonly name = "MockTrendProvider";
  readonly isDemo = true;

  async getTrends(query: TrendQuery): Promise<TrendItem[]> {
    return MOCK_TRENDS.filter((item) => {
      if (query.platform && query.platform !== "All" && item.platform !== query.platform) {
        return false;
      }
      if (query.country && query.country !== "All" && item.country !== query.country) {
        return false;
      }
      if (query.category && query.category !== "All" && item.category !== query.category) {
        return false;
      }
      if (query.timeRange && item.timeRange !== query.timeRange) {
        // Show 24h items inside 7d/30d as well so filters stay rich
        if (query.timeRange === "24h") return false;
      }
      if (query.search) {
        const q = query.search.toLowerCase();
        if (
          !item.title.toLowerCase().includes(q) &&
          !item.category.toLowerCase().includes(q) &&
          !item.format.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }
}

export function getTrendProvider(): TrendProvider {
  // Future official API providers (YouTube Data API / Reddit API) can be returned here
  // when YOUTUBE_API_KEY / REDDIT_CLIENT_ID are configured.
  return new MockTrendProvider();
}
