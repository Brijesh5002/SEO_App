"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SessionProvider, useSession, signOut } from "next-auth/react";
import {
  LayoutDashboard,
  TrendingUp,
  Rocket,
  CalendarDays,
  Wrench,
  BarChart3,
  Search,
  Users,
  Menu,
  X,
  Plus,
  LogIn,
  LogOut,
  Sparkles,
} from "lucide-react";
import { useCadenceStore, CreatorSummary } from "@/lib/social/store";
import { PLATFORMS } from "@/lib/social/validators";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const NAV_ITEMS = [
  { href: "/social-media", label: "Home", icon: LayoutDashboard, exact: true },
  { href: "/social-media/trends", label: "Trends Explorer", icon: TrendingUp },
  { href: "/social-media/launcher", label: "Platform Launcher", icon: Rocket },
  { href: "/social-media/calendar", label: "Content Calendar", icon: CalendarDays },
  { href: "/social-media/tools", label: "Management Tools", icon: Wrench },
  { href: "/social-media/analytics", label: "Creator Analytics", icon: BarChart3 },
];

function CadenceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const {
    activeCreatorId,
    setActiveCreatorId,
    globalSearch,
    setGlobalSearch,
    sidebarOpen,
    setSidebarOpen,
  } = useCadenceStore();

  const [creators, setCreators] = useState<CreatorSummary[]>([]);
  const [showAddCreator, setShowAddCreator] = useState(false);
  const [newName, setNewName] = useState("");
  const [newHandle, setNewHandle] = useState("");
  const [newNiche, setNewNiche] = useState("");
  const [newPlatforms, setNewPlatforms] = useState<string[]>(["Instagram", "YouTube"]);
  const [creatorError, setCreatorError] = useState<string | null>(null);

  const loadCreators = useCallback(async () => {
    try {
      const res = await fetch("/api/social/creators", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCreators(data);
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadCreators();
  }, [loadCreators]);

  // If on login page, render without SaaS shell
  if (pathname === "/social-media/login") {
    return <>{children}</>;
  }

  const handleCreateCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatorError(null);
    try {
      const res = await fetch("/api/social/creators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          handle: newHandle.startsWith("@") ? newHandle : `@${newHandle}`,
          niche: newNiche,
          platforms: newPlatforms,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreatorError(data.error || "Failed to add creator");
        return;
      }
      await loadCreators();
      setActiveCreatorId(data.id);
      setShowAddCreator(false);
      setNewName("");
      setNewHandle("");
      setNewNiche("");
    } catch {
      setCreatorError("Network error");
    }
  };

  return (
    <div className="min-h-[calc(100vh-3rem)] bg-background flex">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        aria-label="Cadence navigation"
        className={`fixed lg:sticky top-12 z-40 h-[calc(100vh-3rem)] w-64 flex-shrink-0 border-r border-border/60 bg-card/95 backdrop-blur-md flex flex-col transition-transform duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Brand strip */}
        <div className="px-4 py-4 border-b border-border/50 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-sm">
              <Sparkles className="size-4" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-foreground block leading-none">
                Cadence
              </span>
              <span className="text-[10px] text-muted-foreground font-medium">
                Social Media OS
              </span>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden p-1 rounded-lg hover:bg-muted text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Nav links */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname?.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? "bg-primary/10 text-primary shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                }`}
              >
                <Icon className="size-4 flex-shrink-0" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Bottom Auth / Account Card */}
        <div className="p-3 border-t border-border/50 space-y-2">
          <div className="px-3 py-2 rounded-xl bg-amber-500/8 border border-amber-500/20 text-[11px] text-amber-600 dark:text-amber-400">
            Demo data active for Trends &amp; seeded Analytics
          </div>
          {session?.user ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground truncate">{session.user.name}</p>
                <p className="text-[10px] text-muted-foreground truncate">{session.user.email}</p>
              </div>
              <button
                onClick={() => signOut({ callbackUrl: "/social-media/login" })}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
              >
                <LogOut className="size-3.5" />
              </button>
            </div>
          ) : (
            <Link
              href="/social-media/login"
              className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-xl text-xs font-semibold bg-muted/60 hover:bg-muted text-foreground transition-colors"
            >
              <LogIn className="size-3.5" />
              Sign In (Email)
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Control Bar */}
        <div className="sticky top-12 z-30 border-b border-border/60 bg-card/85 backdrop-blur-md px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-[200px] max-w-md">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg border border-border/60 hover:bg-muted text-foreground"
            >
              <Menu className="size-4" />
            </button>
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
              <Input
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search trends, tools, or posts…"
                aria-label="Global search"
                className="pl-8 h-9 text-xs rounded-xl bg-background/60"
              />
            </div>
          </div>

          {/* Creator Switcher */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-border/60 bg-background/60">
              <Users className="size-3.5 text-primary flex-shrink-0" />
              <select
                aria-label="Switch creator profile"
                value={activeCreatorId}
                onChange={(e) => setActiveCreatorId(e.target.value)}
                className="bg-transparent text-xs font-medium text-foreground focus:outline-none pr-1"
              >
                <option value="all">All Creators ({creators.length})</option>
                {creators.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.handle})
                  </option>
                ))}
              </select>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowAddCreator(true)}
              className="h-9 px-2.5 rounded-xl text-xs gap-1"
            >
              <Plus className="size-3.5" />
              <span className="hidden sm:inline">Creator</span>
            </Button>
          </div>
        </div>

        {/* Active Page */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </div>
      </div>

      {/* Add Creator Modal */}
      {showAddCreator && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">Add Creator / Client</h2>
              <button
                onClick={() => setShowAddCreator(false)}
                className="p-1 rounded-lg hover:bg-muted text-muted-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
            {creatorError && (
              <p className="text-xs text-red-500 bg-red-500/10 px-3 py-2 rounded-lg">{creatorError}</p>
            )}
            <form onSubmit={handleCreateCreator} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Name</label>
                <Input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Jordan Lee"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Handle</label>
                <Input
                  required
                  value={newHandle}
                  onChange={(e) => setNewHandle(e.target.value)}
                  placeholder="e.g. @jordanbuilds"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Niche</label>
                <Input
                  required
                  value={newNiche}
                  onChange={(e) => setNewNiche(e.target.value)}
                  placeholder="e.g. Tech & SaaS"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Connected Platforms</label>
                <div className="flex flex-wrap gap-1.5">
                  {PLATFORMS.slice(0, 6).map((p) => {
                    const checked = newPlatforms.includes(p);
                    return (
                      <button
                        type="button"
                        key={p}
                        onClick={() =>
                          setNewPlatforms((prev) =>
                            checked ? prev.filter((x) => x !== p) : [...prev, p]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          checked
                            ? "bg-primary text-white border-primary"
                            : "bg-muted/40 text-muted-foreground border-border"
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={() => setShowAddCreator(false)}>
                  Cancel
                </Button>
                <Button type="submit">Save Creator</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SocialMediaLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider basePath="/api/social/auth">
      <CadenceShell>{children}</CadenceShell>
    </SessionProvider>
  );
}
