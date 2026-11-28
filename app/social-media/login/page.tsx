"use client";

import React, { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Sparkles, Mail, Lock, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function CadenceLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("demo@cadence.app");
  const [password, setPassword] = useState("cadence123");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    setLoading(false);
    if (res?.error) {
      setError("Invalid email or password. Try demo@cadence.app / cadence123.");
      return;
    }
    router.push("/social-media");
  };

  return (
    <div className="min-h-[calc(100vh-3rem)] flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-lg space-y-6">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white">
            <Sparkles className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Sign in to Cadence</h1>
            <p className="text-xs text-muted-foreground">All-in-one Social Media Manager</p>
          </div>
        </div>

        {error && (
          <div className="text-xs text-red-500 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1.5">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1.5">Password</label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <Button type="submit" disabled={loading} className="w-full gap-2">
            {loading ? "Signing in…" : "Continue to Cadence"}
            <ArrowRight className="size-4" />
          </Button>
        </form>

        <div className="text-[11px] text-muted-foreground bg-muted/40 rounded-xl p-3">
          Demo credentials pre-filled: <span className="font-semibold text-foreground">demo@cadence.app</span> / <span className="font-semibold text-foreground">cadence123</span>
        </div>
      </div>
    </div>
  );
}
