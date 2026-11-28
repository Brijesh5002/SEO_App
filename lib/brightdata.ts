// lib/brightdata.ts
// Bright Data polling logic - replaces webhook-based approach with direct polling
import { buildPerplexityPrompt } from "@/prompts/perplexity";
import {
  saveRawResults,
  failJob,
} from "@/lib/db";
import { runAnalysis } from "@/lib/analysis";

const BRIGHTDATA_API_KEY = process.env.BRIGHTDATA_API_KEY!;
const DATASET_ID = "gd_m7dhdot1vw9a7gc1n";

/**
 * Trigger Bright Data scraping (no webhook — we'll poll for results)
 */
export async function triggerScraping(
  jobId: string,
  prompt: string,
  country: string = "US"
): Promise<{ snapshotId: string }> {
  const perplexityPrompt = buildPerplexityPrompt(prompt);

  // Trigger without a webhook endpoint since we're polling
  const triggerUrl = `https://api.brightdata.com/datasets/v3/trigger?dataset_id=${DATASET_ID}&format=json&uncompressed_webhook=true&include_errors=true`;

  const response = await fetch(triggerUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${BRIGHTDATA_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: [
        {
          url: "https://www.perplexity.ai",
          prompt: perplexityPrompt,
          country: country,
          index: 1,
        },
      ],
      custom_output_fields: [
        "url",
        "prompt",
        "answer_text",
        "sources",
        "citations",
        "timestamp",
        "input",
      ],
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      `Bright Data trigger failed: HTTP ${response.status} ${response.statusText}${text ? `: ${text}` : ""}`
    );
  }

  const data = await response.json();
  if (!data.snapshot_id) {
    throw new Error("Bright Data did not return a snapshot_id");
  }

  return { snapshotId: data.snapshot_id };
}

/**
 * Poll Bright Data until the snapshot is ready, then run analysis.
 * This runs entirely in background — does not block the API response.
 */
export async function pollAndProcess(
  jobId: string,
  snapshotId: string,
  maxWaitMs: number = 10 * 60 * 1000, // 10 minutes max
  intervalMs: number = 4000 // poll every 4 seconds for faster detection
): Promise<void> {
  const startTime = Date.now();
  const snapshotUrl = `https://api.brightdata.com/datasets/v3/snapshot/${snapshotId}?format=json`;

  console.log(`[BrightData] Starting poll for snapshot: ${snapshotId}`);

  while (Date.now() - startTime < maxWaitMs) {
    await sleep(intervalMs);

    try {
      const response = await fetch(snapshotUrl, {
        headers: {
          Authorization: `Bearer ${BRIGHTDATA_API_KEY}`,
        },
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        console.warn(
          `[BrightData] Poll returned HTTP ${response.status}: ${text}`
        );
        continue;
      }

      // Bright Data returns 200 with status JSON while building
      const contentType = response.headers.get("content-type") ?? "";

      if (contentType.includes("application/json")) {
        // Could be status payload or actual data
        const body = await response.json();

        // If it's a status object with status field
        if (body && typeof body === "object" && !Array.isArray(body) && body.status) {
          const status = body.status as string;
          console.log(`[BrightData] Snapshot status: ${status}`);

          if (status === "failed" || status === "error") {
            await failJob(jobId, `Bright Data snapshot failed with status: ${status}`);
            return;
          }

          if (status === "ready" || status === "completed") {
            // Fetch the actual data now
            const dataResponse = await fetch(snapshotUrl, {
              headers: { Authorization: `Bearer ${BRIGHTDATA_API_KEY}` },
            });
            if (dataResponse.ok) {
              const rawData = await dataResponse.json();
              await processResults(jobId, rawData);
              return;
            }
          }
          // Still building — continue polling
          continue;
        }

        // It's the actual data (array of results)
        if (Array.isArray(body) && body.length > 0) {
          console.log(
            `[BrightData] Got ${body.length} results for snapshot ${snapshotId}`
          );
          await processResults(jobId, body);
          return;
        }

        // Non-empty object that is data
        if (body && typeof body === "object" && !body.status) {
          await processResults(jobId, [body]);
          return;
        }
      }
    } catch (error) {
      console.warn(`[BrightData] Poll error:`, error);
    }
  }

  // Timed out
  await failJob(jobId, `Scraping timed out after ${maxWaitMs / 1000}s`);
  console.error(`[BrightData] Polling timed out for job ${jobId}`);
}

async function processResults(jobId: string, rawData: unknown[]): Promise<void> {
  // Save raw results and set status to analyzing
  await saveRawResults(jobId, rawData);
  console.log(`[BrightData] Raw data saved for job ${jobId}, starting analysis...`);

  // Run AI analysis
  await runAnalysis(jobId);
}

import { ApiSourceStatus } from "./crawler/types";

export interface BrightDataInsights {
  answerText: string;
  sources: Array<{ title: string; url: string; description: string }>;
  status: ApiSourceStatus;
  statusReason: string;
}

/**
 * Bounded Bright Data Perplexity web-research call for use inside runFullCrawl().
 * Runs in parallel with SerpAPI & ScraperAPI and times out gracefully (45s default)
 * so it enriches the report whenever available without blocking the crawl.
 */
export async function fetchBrightDataInsights(
  target: string,
  country: string = "US",
  maxWaitMs: number = 45_000
): Promise<BrightDataInsights> {
  const apiKey = process.env.BRIGHTDATA_API_KEY;
  if (!apiKey) {
    return {
      answerText: "",
      sources: [],
      status: "unavailable",
      statusReason: "BRIGHTDATA_API_KEY is not configured",
    };
  }

  try {
    const perplexityPrompt = buildPerplexityPrompt(target);
    const triggerUrl = `https://api.brightdata.com/datasets/v3/trigger?dataset_id=${DATASET_ID}&format=json&uncompressed_webhook=true&include_errors=true`;

    const triggerRes = await fetch(triggerUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        input: [
          {
            url: "https://www.perplexity.ai",
            prompt: perplexityPrompt,
            country,
            index: 1,
          },
        ],
        custom_output_fields: ["url", "prompt", "answer_text", "sources", "citations", "timestamp", "input"],
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!triggerRes.ok) {
      const status: ApiSourceStatus =
        triggerRes.status === 429 ? "rate_limited" :
        triggerRes.status === 401 || triggerRes.status === 403 ? "unavailable" : "error";
      return {
        answerText: "",
        sources: [],
        status,
        statusReason: `Bright Data trigger HTTP ${triggerRes.status}`,
      };
    }

    const triggerData = await triggerRes.json();
    const snapshotId = triggerData?.snapshot_id;
    if (!snapshotId) {
      return {
        answerText: "",
        sources: [],
        status: "error",
        statusReason: "Bright Data did not return snapshot_id",
      };
    }

    console.log(`[BrightData] Triggered snapshot ${snapshotId} for "${target}" (maxWait=${maxWaitMs}ms)`);
    const startTime = Date.now();
    const snapshotUrl = `https://api.brightdata.com/datasets/v3/snapshot/${snapshotId}?format=json`;

    while (Date.now() - startTime < maxWaitMs) {
      await sleep(3500);
      const pollRes = await fetch(snapshotUrl, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);

      if (!pollRes || !pollRes.ok) continue;
      const body = await pollRes.json().catch(() => null);
      if (!body) continue;

      if (!Array.isArray(body) && body.status) {
        if (body.status === "failed" || body.status === "error") {
          return { answerText: "", sources: [], status: "error", statusReason: `Bright Data snapshot ${body.status}` };
        }
        if (body.status !== "ready" && body.status !== "completed") {
          continue;
        }
        const dataRes = await fetch(snapshotUrl, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10000),
        }).catch(() => null);
        if (!dataRes || !dataRes.ok) continue;
        const items = await dataRes.json().catch(() => []);
        return extractBrightDataPayload(items);
      }

      if (Array.isArray(body) && body.length > 0) {
        return extractBrightDataPayload(body);
      }
      if (typeof body === "object" && body.answer_text) {
        return extractBrightDataPayload([body]);
      }
    }

    return {
      answerText: "",
      sources: [],
      status: "timeout",
      statusReason: `Bright Data snapshot timed out after ${Math.round(maxWaitMs / 1000)}s`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      answerText: "",
      sources: [],
      status: /abort|timeout/i.test(msg) ? "timeout" : "error",
      statusReason: `Bright Data error: ${msg}`,
    };
  }
}

function extractBrightDataPayload(items: unknown[]): BrightDataInsights {
  const first = (items?.[0] || {}) as {
    answer_text?: string;
    sources?: Array<{ title?: string; url?: string; description?: string }>;
    citations?: Array<{ title?: string; url?: string; description?: string }>;
  };
  const answerText = String(first.answer_text ?? "").trim();
  const rawSources = [
    ...(Array.isArray(first.sources) ? first.sources : []),
    ...(Array.isArray(first.citations) ? first.citations : []),
  ];
  const seen = new Set<string>();
  const sources: Array<{ title: string; url: string; description: string }> = [];
  for (const s of rawSources) {
    const url = String(s?.url ?? "").trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    sources.push({
      title: String(s?.title ?? url).trim(),
      url,
      description: String(s?.description ?? "").trim(),
    });
  }

  if (!answerText && sources.length === 0) {
    return { answerText: "", sources: [], status: "no_data", statusReason: "Bright Data returned empty payload" };
  }

  console.log(`[BrightData] Extracted ${answerText.length} chars and ${sources.length} sources`);
  return {
    answerText,
    sources,
    status: "ok",
    statusReason: `Bright Data returned ${sources.length} sources and ${answerText.length} chars of web intelligence`,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
