"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchInterestsCatalog } from "@/services/profile";

export default function ExplorePage() {
  const [query, setQuery] = useState("");
  const { data: interests = [], isLoading, isError } = useQuery({
    queryKey: ["interests-catalog"],
    queryFn: fetchInterestsCatalog,
    retry: false,
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return interests;
    return interests.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
    );
  }, [interests, query]);

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-[var(--foreground)] sm:text-2xl">
        Interests
      </h1>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter interests or categories..."
          className="pl-10"
        />
      </div>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : isError ? (
        <Card className="p-5 text-sm text-[var(--muted-foreground)]">
          Could not load `/api/v1/interests` (ensure backend is running with PostgreSQL connected).
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          {filtered.map((interest) => (
            <Card key={interest.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-semibold text-[var(--foreground)]">
                  {interest.name}
                </p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {interest.category}
                </p>
              </div>
              <Sparkles className="h-4 w-4 text-[var(--primary)]" />
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
