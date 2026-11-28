"use client";

import React from "react";
import { SeoReport } from "@/lib/seo-schema";
import { Share2, ExternalLink, Globe } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";

interface Props {
  seoReport: SeoReport;
}

export function SocialPlatformsPanel({ seoReport }: Props) {
  const platforms = seoReport?.social_presence?.platforms ?? [];

  return (
    <div className="glass rounded-2xl shadow-apple overflow-hidden print:break-inside-avoid">
      <div className="flex items-center justify-between px-5 py-4 border-b border-border/60 gap-3">
        <div className="flex items-center gap-2.5">
          <div className="size-8 rounded-lg bg-pink-500/10 flex items-center justify-center">
            <Share2 className="size-4 text-pink-500" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Social &amp; Platform Presence</h3>
            <p className="text-xs text-muted-foreground">
              Official social profiles and external platform footprints
            </p>
          </div>
        </div>
        <span className="text-xs font-medium text-muted-foreground px-2.5 py-0.5 rounded-full bg-muted/50">
          {platforms.length} platform{platforms.length !== 1 ? "s" : ""}
        </span>
      </div>

      {platforms.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={Globe}
            title="No Social Platforms Detected"
            description="No linked social media profiles or external platform pages were discovered for this domain."
          />
        </div>
      ) : (
        <div className="p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {platforms.map((p, i) => {
            const evidenceQuote = p.evidence?.[0]?.quote;
            return (
              <div
                key={i}
                className="flex flex-col justify-between p-3.5 rounded-xl border border-border/60 bg-background/40 hover:bg-background/80 transition-colors print:break-inside-avoid"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-sm font-semibold text-foreground">{p.platform}</span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-600 dark:text-pink-400">
                      Detected
                    </span>
                  </div>
                  {evidenceQuote && (
                    <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                      {evidenceQuote}
                    </p>
                  )}
                </div>
                {p.url && (
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                  >
                    Visit Profile <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
