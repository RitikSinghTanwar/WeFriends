"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchStoryTrays, type StoryTrayDto } from "@/services/stories";

export function useStoryTrays(enabled: boolean) {
  const query = useQuery({
    queryKey: ["stories"],
    queryFn: fetchStoryTrays,
    enabled,
    refetchInterval: 60000,
    retry: false,
  });

  const trays = useMemo(() => query.data ?? [], [query.data]);

  const trayIndexByUserId = useMemo(() => {
    const map = new Map<string, number>();
    trays.forEach((tray: StoryTrayDto, idx: number) => {
      map.set(tray.userId, idx);
    });
    return map;
  }, [trays]);

  return {
    trays,
    trayIndexByUserId,
    isLoading: query.isLoading,
  };
}
