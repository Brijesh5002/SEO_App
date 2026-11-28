"use server";

import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { auth } from "@clerk/nextjs/server";
import { runFullCrawl, formatCrawlResultForAnalysis } from "@/lib/crawler";

const startScraping = async (
  prompt: string,
  existingJobId?: string,
  _country: string = "US"
) => {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("User ID is required");
  }

  // Initialize Convex client
  const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

  let jobId: string;

  if (existingJobId) {
    // Check if we can use smart retry (analysis only)
    const retryInfo = await convex.query(api.scrapingJobs.canUseSmartRetry, {
      jobId: existingJobId as Id<"scrapingJobs">,
      userId: userId,
    });

    if (retryInfo.canRetryAnalysisOnly) {
      console.log("Using smart retry - analysis only for job:", existingJobId);

      // Import the retry analysis action
      const retryAnalysisOnly = (await import("./retryAnalysis")).default;

      const result = await retryAnalysisOnly(existingJobId);
      if (result.ok) {
        return {
          ok: true,
          data: { snapshot_id: null }, // No new snapshot for analysis retry
          jobId: existingJobId,
          smartRetry: true,
        };
      } else {
        return {
          ok: false,
          error: result.error || "Smart retry failed",
        };
      }
    } else {
      console.log("Full retry required for job:", existingJobId);
      // Retry existing job - reset it to pending status
      await convex.mutation(api.scrapingJobs.retryJob, {
        jobId: existingJobId as Id<"scrapingJobs">,
      });
      jobId = existingJobId;
    }
  } else {
    // Create a new job record in the database
    jobId = await convex.mutation(api.scrapingJobs.createScrapingJob, {
      originalPrompt: prompt,
      userId: userId,
    });
  }

  try {
    const crawlResult = await runFullCrawl(prompt);
    const formattedResults = formatCrawlResultForAnalysis(crawlResult);

    return { ok: true, data: formattedResults, jobId };
  } catch (error) {
    console.error(error);
    // Mark job as failed
    await convex.mutation(api.scrapingJobs.failJob, {
      jobId: jobId as Id<"scrapingJobs">,
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
};

export default startScraping;
