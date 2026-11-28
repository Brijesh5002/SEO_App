import { z } from "zod";

export const PLATFORMS = [
  "Instagram",
  "YouTube",
  "X",
  "TikTok",
  "LinkedIn",
  "Facebook",
  "Pinterest",
  "Threads",
  "Reddit",
] as const;

export const POST_STATUSES = ["IDEA", "DRAFT", "SCHEDULED", "POSTED"] as const;

export const postSchema = z.object({
  creatorId: z.string().min(1, "Creator is required"),
  title: z.string().min(2, "Title must be at least 2 characters").max(120),
  caption: z.string().max(2200).default(""),
  platforms: z.array(z.string()).min(1, "Select at least one platform"),
  hashtags: z.array(z.string()).default([]),
  mediaPlaceholder: z.string().optional().nullable(),
  status: z.enum(POST_STATUSES).default("DRAFT"),
  scheduledAt: z.string().min(1, "Date and time are required"),
});

export const creatorSchema = z.object({
  name: z.string().min(2, "Name is required").max(80),
  handle: z.string().min(2, "Handle is required").max(60),
  avatarUrl: z.string().optional().nullable(),
  niche: z.string().min(2, "Niche is required").max(60),
  platforms: z.array(z.string()).min(1, "Select at least one platform"),
});

export const customLauncherSchema = z.object({
  name: z.string().min(2, "Name is required").max(60),
  url: z.string().url("Enter a valid URL starting with https://"),
  category: z.string().min(2).default("Custom"),
});

export const customToolSchema = z.object({
  name: z.string().min(2, "Name is required").max(60),
  category: z.string().min(2, "Category is required"),
  description: z.string().min(4, "Short description required").max(200),
  url: z.string().url("Enter a valid URL starting with https://"),
});

export const savedTrendSchema = z.object({
  platform: z.string().min(1),
  title: z.string().min(1),
  category: z.string().default("General"),
  country: z.string().default("US"),
  growthPct: z.number().default(0),
  volume: z.string().default("0"),
  format: z.string().default("Post"),
});
