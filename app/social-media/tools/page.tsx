"use client";

import React, { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Wrench,
  Star,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useCadenceStore } from "@/lib/social/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ToolItem {
  id: string;
  key: string;
  name: string;
  category: string;
  description: string;
  url: string;
  isFavorite: boolean;
  isCustom: boolean;
}

export default function ManagementToolsPage() {
  const { globalSearch } = useCadenceStore();
  const [tools, setTools] = useState<ToolItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [localSearch, setLocalSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Scheduling");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/social/tools", { cache: "no-store" });
      if (res.ok) setTools(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleFavorite = async (tool: ToolItem) => {
    const next = !tool.isFavorite;
    setTools((prev) => prev.map((t) => (t.id === tool.id ? { ...t, isFavorite: next } : t)));
    await fetch("/api/social/tools", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: tool.id, isFavorite: next }),
    });
  };

  const handleAddTool = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/social/tools", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, category, description, url }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to add tool");
      return;
    }
    setTools((prev) => [data, ...prev]);
    setShowAdd(false);
    setName("");
    setDescription("");
    setUrl("");
  };

  const handleDelete = async (id: string) => {
    setTools((prev) => prev.filter((t) => t.id !== id));
    await fetch(`/api/social/tools?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  };

  const categories = ["All", ...Array.from(new Set(tools.map((t) => t.category)))];
  const effectiveQuery = (localSearch || globalSearch).toLowerCase();

  const filtered = tools.filter((t) => {
    if (activeCategory !== "All" && t.category !== activeCategory) return false;
    if (favoritesOnly && !t.isFavorite) return false;
    if (
      effectiveQuery &&
      !t.name.toLowerCase().includes(effectiveQuery) &&
      !t.description.toLowerCase().includes(effectiveQuery) &&
      !t.category.toLowerCase().includes(effectiveQuery)
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <Wrench className="size-6 text-primary" />
            Management Tools Hub
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Curated directory of scheduling, design, video, analytics, AI, and link-in-bio tools.
          </p>
        </div>
        <Button onClick={() => setShowAdd(true)} className="gap-1.5 rounded-xl self-start">
          <Plus className="size-4" />
          Add Custom Tool
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                activeCategory === cat
                  ? "bg-primary text-white"
                  : "bg-muted/50 text-muted-foreground hover:text-foreground"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-52">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter tools…"
              className="pl-8 h-9 text-xs rounded-xl"
            />
          </div>
          <Button
            variant={favoritesOnly ? "default" : "outline"}
            size="sm"
            onClick={() => setFavoritesOnly((v) => !v)}
            className="h-9 rounded-xl gap-1.5 text-xs"
          >
            <Star className={`size-3.5 ${favoritesOnly ? "fill-current" : ""}`} />
            Favorites
          </Button>
        </div>
      </div>

      {/* Tools Grid */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-36 rounded-2xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          No tools match your current filter.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tool) => (
            <motion.div
              key={tool.id}
              layout
              className="rounded-2xl border border-border/70 bg-card p-5 flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                      {tool.category}
                    </span>
                    <h2 className="text-base font-semibold text-foreground mt-2">{tool.name}</h2>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => toggleFavorite(tool)}
                      aria-label={`Favorite ${tool.name}`}
                      className={`p-1.5 rounded-lg transition-colors ${
                        tool.isFavorite ? "text-amber-500 bg-amber-500/10" : "text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      <Star className={`size-4 ${tool.isFavorite ? "fill-current" : ""}`} />
                    </button>
                    {tool.isCustom && (
                      <button
                        onClick={() => handleDelete(tool.id)}
                        aria-label={`Remove ${tool.name}`}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-muted"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{tool.description}</p>
              </div>

              <a
                href={tool.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between px-3 py-2 rounded-xl bg-muted/40 hover:bg-muted text-xs font-semibold text-foreground transition-colors"
              >
                <span>Open {tool.name}</span>
                <ExternalLink className="size-3.5 text-primary" />
              </a>
            </motion.div>
          ))}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">Add Custom Tool</h2>
              <button onClick={() => setShowAdd(false)} className="p-1 rounded-lg hover:bg-muted">
                <X className="size-4" />
              </button>
            </div>
            {error && <p className="text-xs text-red-500 bg-red-500/10 px-3 py-2 rounded-lg">{error}</p>}
            <form onSubmit={handleAddTool} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Tool Name</label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. OpusClip" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Category</label>
                <Input required value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Video" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Description</label>
                <Input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="AI short-form video repurposing" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Website URL</label>
                <Input required type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.opus.pro/" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={() => setShowAdd(false)}>Cancel</Button>
                <Button type="submit">Add Tool</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
