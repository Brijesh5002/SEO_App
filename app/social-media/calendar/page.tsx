"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { EventDropArg, EventClickArg } from "@fullcalendar/core";
import {
  CalendarDays,
  Plus,
  Download,
  Bell,
  CheckSquare,
  AlertCircle,
  Trash2,
  X,
} from "lucide-react";
import { useCadenceStore, CreatorSummary } from "@/lib/social/store";
import { PLATFORMS, POST_STATUSES } from "@/lib/social/validators";
import { generateIcsCalendar } from "@/lib/social/ics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface PostItem {
  id: string;
  creatorId: string;
  creatorName: string;
  title: string;
  caption: string;
  platforms: string[];
  hashtags: string[];
  mediaPlaceholder: string | null;
  status: "IDEA" | "DRAFT" | "SCHEDULED" | "POSTED";
  scheduledAt: string;
}

const STATUS_COLORS: Record<string, string> = {
  IDEA: "#8b5cf6",
  DRAFT: "#f59e0b",
  SCHEDULED: "#3b82f6",
  POSTED: "#10b981",
};

const PLATFORM_COLORS: Record<string, string> = {
  Instagram: "#e1306c",
  YouTube: "#ef4444",
  X: "#334155",
  TikTok: "#06b6d4",
  LinkedIn: "#0284c7",
  Facebook: "#2563eb",
  Pinterest: "#dc2626",
  Threads: "#6366f1",
  Reddit: "#f97316",
};

function toLocalDatetimeInput(isoOrDate: Date | string): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ContentCalendarPage() {
  const { activeCreatorId, globalSearch, draftPrefill, setDraftPrefill } = useCadenceStore();
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [creators, setCreators] = useState<CreatorSummary[]>([]);
  const [colorMode, setColorMode] = useState<"status" | "platform">("status");
  const [viewMode, setViewMode] = useState<"calendar" | "checklist">("calendar");
  const [notifStatus, setNotifStatus] = useState<string | null>(null);

  // Composer Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [platforms, setPlatforms] = useState<string[]>(["Instagram"]);
  const [hashtagsText, setHashtagsText] = useState("#ContentCreator");
  const [mediaPlaceholder, setMediaPlaceholder] = useState("1080x1350 Carousel / Reel");
  const [status, setStatus] = useState<"IDEA" | "DRAFT" | "SCHEDULED" | "POSTED">("SCHEDULED");
  const [creatorId, setCreatorId] = useState("");
  const [scheduledAt, setScheduledAt] = useState(toLocalDatetimeInput(new Date()));
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [pRes, cRes] = await Promise.all([
      fetch(`/api/social/posts?creatorId=${encodeURIComponent(activeCreatorId)}`, { cache: "no-store" }),
      fetch("/api/social/creators", { cache: "no-store" }),
    ]);
    if (pRes.ok) setPosts(await pRes.json());
    if (cRes.ok) {
      const cList = await cRes.json();
      setCreators(cList);
      if (cList.length > 0 && !creatorId) {
        setCreatorId(activeCreatorId !== "all" ? activeCreatorId : cList[0].id);
      }
    }
  }, [activeCreatorId, creatorId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Auto-open composer if user clicked "Add to calendar" from Trends Explorer
  useEffect(() => {
    if (draftPrefill) {
      setEditingId(null);
      setTitle(draftPrefill.title);
      setCaption(draftPrefill.caption || "");
      setPlatforms(draftPrefill.platforms?.length ? draftPrefill.platforms : ["Instagram"]);
      setHashtagsText((draftPrefill.hashtags || ["#Trending"]).join(" "));
      setStatus("IDEA");
      setScheduledAt(toLocalDatetimeInput(new Date(Date.now() + 24 * 3600 * 1000)));
      if (creators.length > 0) {
        setCreatorId(activeCreatorId !== "all" ? activeCreatorId : creators[0].id);
      }
      setShowModal(true);
      setDraftPrefill(null);
    }
  }, [draftPrefill, setDraftPrefill, creators, activeCreatorId]);

  const openNewModal = (dateStr?: string) => {
    setEditingId(null);
    setTitle("");
    setCaption("");
    setPlatforms(["Instagram"]);
    setHashtagsText("#Cadence #SocialMedia");
    setMediaPlaceholder("9:16 Reel / Carousel");
    setStatus("SCHEDULED");
    setCreatorId(
      activeCreatorId !== "all"
        ? activeCreatorId
        : creators[0]?.id || ""
    );
    setScheduledAt(dateStr ? toLocalDatetimeInput(new Date(dateStr)) : toLocalDatetimeInput(new Date()));
    setFormError(null);
    setShowModal(true);
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const hashtags = hashtagsText
      .split(/[\s,]+/)
      .map((h) => h.trim())
      .filter(Boolean)
      .map((h) => (h.startsWith("#") ? h : `#${h}`));

    const payload = {
      ...(editingId ? { id: editingId } : {}),
      creatorId: creatorId || creators[0]?.id,
      title,
      caption,
      platforms,
      hashtags,
      mediaPlaceholder,
      status,
      scheduledAt: new Date(scheduledAt).toISOString(),
    };

    const res = await fetch("/api/social/posts", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setFormError(data.error || "Failed to save post");
      return;
    }
    setShowModal(false);
    loadData();
  };

  const handleEventDrop = async (info: EventDropArg) => {
    if (!info.event.start) return;
    const newDate = info.event.start.toISOString();
    setPosts((prev) =>
      prev.map((p) => (p.id === info.event.id ? { ...p, scheduledAt: newDate } : p))
    );
    await fetch("/api/social/posts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: info.event.id, scheduledAt: newDate }),
    });
  };

  const handleEventClick = (info: EventClickArg) => {
    const found = posts.find((p) => p.id === info.event.id);
    if (!found) return;
    setEditingId(found.id);
    setTitle(found.title);
    setCaption(found.caption);
    setPlatforms(found.platforms);
    setHashtagsText(found.hashtags.join(" "));
    setMediaPlaceholder(found.mediaPlaceholder || "");
    setStatus(found.status);
    setCreatorId(found.creatorId);
    setScheduledAt(toLocalDatetimeInput(found.scheduledAt));
    setFormError(null);
    setShowModal(true);
  };

  const handleDeletePost = async () => {
    if (!editingId) return;
    await fetch(`/api/social/posts?id=${encodeURIComponent(editingId)}`, { method: "DELETE" });
    setShowModal(false);
    loadData();
  };

  const toggleChecklistStatus = async (post: PostItem) => {
    const nextStatus = post.status === "POSTED" ? "SCHEDULED" : "POSTED";
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, status: nextStatus } : p)));
    await fetch("/api/social/posts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: post.id, status: nextStatus }),
    });
  };

  const handleExportIcs = () => {
    const ics = generateIcsCalendar(posts);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cadence-content-calendar.ics";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleEnableReminders = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifStatus("Browser notifications not supported");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      const todayKey = new Date().toDateString();
      const dueToday = posts.filter(
        (p) => new Date(p.scheduledAt).toDateString() === todayKey && p.status !== "POSTED"
      );
      new Notification("Cadence Reminders Enabled", {
        body:
          dueToday.length > 0
            ? `You have ${dueToday.length} post(s) scheduled for today.`
            : "No pending posts due today — you're all caught up!",
      });
      setNotifStatus(`Reminders active (${dueToday.length} due today)`);
    } else {
      setNotifStatus("Notification permission denied");
    }
  };

  const visiblePosts = useMemo(() => {
    if (!globalSearch) return posts;
    const q = globalSearch.toLowerCase();
    return posts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q) ||
        p.platforms.some((pl) => pl.toLowerCase().includes(q))
    );
  }, [posts, globalSearch]);

  const calendarEvents = useMemo(
    () =>
      visiblePosts.map((p) => {
        const bg =
          colorMode === "status"
            ? STATUS_COLORS[p.status] || "#3b82f6"
            : PLATFORM_COLORS[p.platforms[0]] || "#6366f1";
        return {
          id: p.id,
          title: `${p.title} (${p.platforms[0] || "Social"})`,
          start: p.scheduledAt,
          backgroundColor: bg,
          borderColor: bg,
        };
      }),
    [visiblePosts, colorMode]
  );

  // "Plan next 7 days" gap analyzer
  const next7Days = useMemo(() => {
    const days: Array<{ dateLabel: string; isoDate: string; posts: PostItem[] }> = [];
    const base = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(base);
      d.setDate(d.getDate() + i);
      d.setHours(12, 0, 0, 0);
      const dayKey = d.toDateString();
      const dayPosts = visiblePosts.filter((p) => new Date(p.scheduledAt).toDateString() === dayKey);
      days.push({
        dateLabel: i === 0 ? "Today" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
        isoDate: d.toISOString(),
        posts: dayPosts,
      });
    }
    return days;
  }, [visiblePosts]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <CalendarDays className="size-6 text-primary" />
            Content Calendar Planner
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Drag and drop posts to reschedule, spot 7-day content gaps, or export to .ics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl p-1 bg-muted/50 border border-border/50">
            <button
              onClick={() => setViewMode("calendar")}
              className={`px-3 py-1 rounded-lg text-xs font-medium ${
                viewMode === "calendar" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
              }`}
            >
              Calendar
            </button>
            <button
              onClick={() => setViewMode("checklist")}
              className={`px-3 py-1 rounded-lg text-xs font-medium ${
                viewMode === "checklist" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
              }`}
            >
              Checklist
            </button>
          </div>

          <select
            aria-label="Color code by"
            value={colorMode}
            onChange={(e) => setColorMode(e.target.value as "status" | "platform")}
            className="h-9 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-foreground"
          >
            <option value="status">Color: Status</option>
            <option value="platform">Color: Platform</option>
          </select>

          <Button variant="outline" size="sm" onClick={handleEnableReminders} className="h-9 rounded-xl gap-1.5 text-xs">
            <Bell className="size-3.5" />
            Reminders
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportIcs} className="h-9 rounded-xl gap-1.5 text-xs">
            <Download className="size-3.5" />
            Export .ics
          </Button>
          <Button size="sm" onClick={() => openNewModal()} className="h-9 rounded-xl gap-1.5 text-xs">
            <Plus className="size-3.5" />
            New Post
          </Button>
        </div>
      </div>

      {notifStatus && (
        <div className="text-xs px-3 py-2 rounded-xl bg-primary/10 text-primary border border-primary/20">
          {notifStatus}
        </div>
      )}

      {/* Main Grid: Calendar/Checklist + Plan Next 7 Days */}
      <div className="grid xl:grid-cols-[1fr_320px] gap-6 items-start">
        <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-xs overflow-x-auto">
          {viewMode === "calendar" ? (
            <FullCalendar
              plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
              initialView="dayGridMonth"
              headerToolbar={{
                left: "prev,next today",
                center: "title",
                right: "dayGridMonth,timeGridWeek,timeGridDay",
              }}
              events={calendarEvents}
              editable
              selectable
              height="auto"
              dateClick={(arg) => openNewModal(arg.dateStr)}
              eventDrop={handleEventDrop}
              eventClick={handleEventClick}
            />
          ) : (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <CheckSquare className="size-4 text-primary" />
                Daily &amp; Weekly Publishing Checklist
              </h2>
              {visiblePosts.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">No posts scheduled yet.</p>
              ) : (
                <div className="divide-y divide-border/50">
                  {visiblePosts.map((post) => (
                    <div key={post.id} className="py-3 flex items-center justify-between gap-3">
                      <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={post.status === "POSTED"}
                          onChange={() => toggleChecklistStatus(post)}
                          className="mt-1 size-4 rounded border-border accent-primary"
                        />
                        <div className="min-w-0">
                          <p className={`text-sm font-semibold ${post.status === "POSTED" ? "line-through text-muted-foreground" : "text-foreground"}`}>
                            {post.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(post.scheduledAt).toLocaleString()} · {post.platforms.join(", ")} · {post.creatorName}
                          </p>
                        </div>
                      </label>
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                        style={{ backgroundColor: STATUS_COLORS[post.status] }}
                      >
                        {post.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Plan Next 7 Days Side Panel */}
        <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-xs space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Plan Next 7 Days</h2>
            <p className="text-xs text-muted-foreground">Upcoming schedule &amp; content gaps</p>
          </div>
          <div className="space-y-2.5">
            {next7Days.map((day) => {
              const isGap = day.posts.length === 0;
              return (
                <div
                  key={day.dateLabel}
                  className={`p-3 rounded-xl border ${
                    isGap
                      ? "bg-amber-500/5 border-amber-500/20"
                      : "bg-background/50 border-border/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-foreground">{day.dateLabel}</span>
                    {isGap ? (
                      <button
                        onClick={() => openNewModal(day.isoDate)}
                        className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1"
                      >
                        <AlertCircle className="size-3" />
                        Fill gap
                      </button>
                    ) : (
                      <span className="text-[10px] text-muted-foreground">{day.posts.length} post(s)</span>
                    )}
                  </div>
                  {day.posts.map((p) => (
                    <div key={p.id} className="text-[11px] text-muted-foreground truncate">
                      • {p.title} ({p.platforms[0]})
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Create / Edit Post Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">
                {editingId ? "Edit Scheduled Post" : "Create New Post"}
              </h2>
              <button onClick={() => setShowModal(false)} className="p-1 rounded-lg hover:bg-muted">
                <X className="size-4" />
              </button>
            </div>
            {formError && <p className="text-xs text-red-500 bg-red-500/10 px-3 py-2 rounded-lg">{formError}</p>}

            <form onSubmit={handleSavePost} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Title</label>
                <Input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Product Launch Reel" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Caption</label>
                <textarea
                  rows={3}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Write hook, body, and CTA…"
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Creator</label>
                  <select
                    value={creatorId}
                    onChange={(e) => setCreatorId(e.target.value)}
                    className="w-full h-9 rounded-xl border border-input bg-background px-2.5 text-xs text-foreground"
                  >
                    {creators.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PostItem["status"])}
                    className="w-full h-9 rounded-xl border border-input bg-background px-2.5 text-xs text-foreground"
                  >
                    {POST_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Date &amp; Time</label>
                <Input
                  type="datetime-local"
                  required
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Platforms</label>
                <div className="flex flex-wrap gap-1.5">
                  {PLATFORMS.map((p) => {
                    const active = platforms.includes(p);
                    return (
                      <button
                        type="button"
                        key={p}
                        onClick={() =>
                          setPlatforms((prev) =>
                            active ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                          active ? "bg-primary text-white border-primary" : "bg-muted/40 text-muted-foreground border-border"
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Hashtags</label>
                  <Input value={hashtagsText} onChange={(e) => setHashtagsText(e.target.value)} placeholder="#AI #Growth" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Media Placeholder</label>
                  <Input value={mediaPlaceholder} onChange={(e) => setMediaPlaceholder(e.target.value)} placeholder="9:16 Video" />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                {editingId ? (
                  <Button type="button" variant="destructive" size="sm" onClick={handleDeletePost} className="gap-1">
                    <Trash2 className="size-3.5" />
                    Delete
                  </Button>
                ) : (
                  <div />
                )}
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" onClick={() => setShowModal(false)}>Cancel</Button>
                  <Button type="submit">{editingId ? "Save Changes" : "Schedule Post"}</Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
