// lib/social/ics.ts
// Generates RFC 5545 .ics calendar export for scheduled social posts

export interface IcsEventInput {
  id: string;
  title: string;
  caption: string;
  platforms: string[];
  status: string;
  scheduledAt: string | Date;
}

function formatIcsDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

export function generateIcsCalendar(posts: IcsEventInput[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cadence//Social Media Content Calendar//EN",
    "CALSCALE:GREGORIAN",
  ];

  for (const post of posts) {
    const start = new Date(post.scheduledAt);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${post.id}@cadence.app`,
      `DTSTAMP:${formatIcsDate(new Date())}`,
      `DTSTART:${formatIcsDate(start)}`,
      `DTEND:${formatIcsDate(end)}`,
      `SUMMARY:${escapeIcs(`[${post.status}] ${post.title} (${post.platforms.join(", ")})`)}`,
      `DESCRIPTION:${escapeIcs(post.caption || "")}`,
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
