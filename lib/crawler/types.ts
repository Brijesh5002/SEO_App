// lib/crawler/types.ts
// Shared status metadata types for crawler agents and external API integrations

export type ApiSourceStatus =
  | "ok"
  | "unavailable"
  | "timeout"
  | "rate_limited"
  | "no_data"
  | "blocked_or_restricted"
  | "error";

export interface SourceFetchDiagnostic {
  status: ApiSourceStatus;
  reason: string;
  httpStatus?: number;
}
