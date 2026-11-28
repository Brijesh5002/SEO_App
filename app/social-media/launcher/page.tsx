"use client";

import React, { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Rocket,
  Pin,
  PinOff,
  ExternalLink,
  Plus,
  GripVertical,
  Trash2,
  X,
} from "lucide-react";
import { useCadenceStore } from "@/lib/social/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface LauncherTile {
  id: string;
  key: string;
  name: string;
  url: string;
  category: string;
  isPinned: boolean;
  isCustom: boolean;
  sortOrder: number;
}

const ACCENT_MAP: Record<string, string> = {
  instagram: "from-pink-500/15 to-orange-500/15 border-pink-500/25",
  "youtube-studio": "from-red-500/15 to-rose-500/15 border-red-500/25",
  x: "from-zinc-500/15 to-slate-500/15 border-zinc-500/25",
  linkedin: "from-blue-500/15 to-cyan-500/15 border-blue-500/25",
  facebook: "from-blue-600/15 to-indigo-500/15 border-blue-600/25",
  tiktok: "from-cyan-500/15 to-pink-500/15 border-cyan-500/25",
  pinterest: "from-red-600/15 to-pink-500/15 border-red-600/25",
  threads: "from-purple-500/15 to-zinc-500/15 border-purple-500/25",
  whatsapp: "from-green-500/15 to-emerald-500/15 border-green-500/25",
  telegram: "from-sky-500/15 to-blue-500/15 border-sky-500/25",
};

export default function PlatformLauncherPage() {
  const { globalSearch } = useCadenceStore();
  const [tiles, setTiles] = useState<LauncherTile[]>([]);
  const [loading, setLoading] = useState(true);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState("Custom");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/social/launcher", { cache: "no-store" });
      if (res.ok) setTiles(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const togglePin = async (tile: LauncherTile) => {
    const next = !tile.isPinned;
    setTiles((prev) => prev.map((t) => (t.id === tile.id ? { ...t, isPinned: next } : t)));
    await fetch("/api/social/launcher", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: tile.id, isPinned: next }),
    });
  };

  const handleDrop = async (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const fromIdx = tiles.findIndex((t) => t.id === draggedId);
    const toIdx = tiles.findIndex((t) => t.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;

    const reordered = [...tiles];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    setTiles(reordered);
    setDraggedId(null);

    await fetch("/api/social/launcher", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: reordered.map((t) => t.id) }),
    });
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/social/launcher", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, url, category }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to add link");
      return;
    }
    setTiles((prev) => [...prev, data]);
    setShowAdd(false);
    setName("");
    setUrl("");
  };

  const handleDeleteCustom = async (id: string) => {
    setTiles((prev) => prev.filter((t) => t.id !== id));
    await fetch(`/api/social/launcher?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  };

  const filtered = tiles
    .filter((t) => {
      if (!globalSearch) return true;
      const q = globalSearch.toLowerCase();
      return t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
    })
    .sort((a, b) => Number(b.isPinned) - Number(a.isPinned));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <Rocket className="size-6 text-primary" />
            Platform Launcher
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Jump directly into any creator studio. Drag tiles to reorder or pin your daily favorites.
          </p>
        </div>
        <Button onClick={() => setShowAdd(true)} className="gap-1.5 rounded-xl self-start">
          <Plus className="size-4" />
          Add Custom Link
        </Button>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-32 rounded-2xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((tile) => {
            const accent = ACCENT_MAP[tile.key] || "from-primary/10 to-purple-500/10 border-border/60";
            return (
              <motion.div
                key={tile.id}
                layout
                draggable
                onDragStart={() => setDraggedId(tile.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(tile.id)}
                className={`group relative rounded-2xl border bg-gradient-to-br ${accent} p-4 flex flex-col justify-between gap-4 cursor-grab active:cursor-grabbing hover:shadow-md transition-shadow`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <GripVertical className="size-4 text-muted-foreground/60 flex-shrink-0" />
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-foreground truncate">{tile.name}</h2>
                      <span className="text-[11px] text-muted-foreground">{tile.category}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => togglePin(tile)}
                      aria-label={tile.isPinned ? `Unpin ${tile.name}` : `Pin ${tile.name}`}
                      title={tile.isPinned ? "Unpin" : "Pin to top"}
                      className={`p-1.5 rounded-lg transition-colors ${
                        tile.isPinned
                          ? "bg-primary/15 text-primary"
                          : "text-muted-foreground hover:bg-background/60"
                      }`}
                    >
                      {tile.isPinned ? <Pin className="size-3.5" /> : <PinOff className="size-3.5" />}
                    </button>
                    {tile.isCustom && (
                      <button
                        onClick={() => handleDeleteCustom(tile.id)}
                        aria-label={`Delete ${tile.name}`}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-background/60"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <a
                  href={tile.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between px-3 py-2 rounded-xl bg-background/80 hover:bg-background text-xs font-semibold text-foreground border border-border/50 transition-colors"
                >
                  <span>Open Studio</span>
                  <ExternalLink className="size-3.5 text-primary" />
                </a>
              </motion.div>
            );
          })}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">Add Custom Platform Link</h2>
              <button onClick={() => setShowAdd(false)} className="p-1 rounded-lg hover:bg-muted">
                <X className="size-4" />
              </button>
            </div>
            {error && <p className="text-xs text-red-500 bg-red-500/10 px-3 py-2 rounded-lg">{error}</p>}
            <form onSubmit={handleAddCustom} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Platform / Link Name</label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Substack Dashboard" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Studio URL</label>
                <Input required type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://substack.com/publish" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Category</label>
                <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Newsletter" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={() => setShowAdd(false)}>Cancel</Button>
                <Button type="submit">Add Link</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
