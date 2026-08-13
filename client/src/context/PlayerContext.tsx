import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Player } from "@shared/schema";

interface PlayerContextValue {
  player: Player | null;
  isLoading: boolean;
  /** Creates a new player identity (name entry). Throws on validation error. */
  identify: (name: string) => Promise<Player>;
  /** Clears local identity. Caller is responsible for updating the URL. */
  forget: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

function readPidFromUrl(): string | null {
  try {
    return new URLSearchParams(window.location.search).get("pid");
  } catch {
    return null;
  }
}

/** Strips the `pid` query param from the current URL without touching the hash route. */
export function stripPidFromUrl() {
  const url = new URL(window.location.href);
  url.search = "";
  window.history.replaceState(window.history.state, "", url.href);
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [pid, setPid] = useState<string | null>(() => readPidFromUrl());

  const query = useQuery<Player>({
    queryKey: ["/api/players", pid],
    enabled: !!pid,
    retry: false,
  });

  const identifyMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await apiRequest("POST", "/api/players", { name });
      return (await res.json()) as Player;
    },
  });

  const value = useMemo<PlayerContextValue>(
    () => ({
      player: pid ? query.data ?? null : null,
      isLoading: !!pid && query.isLoading,
      identify: async (name: string) => {
        const player = await identifyMutation.mutateAsync(name);
        queryClient.setQueryData(["/api/players", player.id], player);
        setPid(player.id);
        return player;
      },
      forget: () => {
        setPid(null);
        stripPidFromUrl();
      },
    }),
    [pid, query.data, query.isLoading, identifyMutation],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within a PlayerProvider");
  return ctx;
}

/** Builds an href that preserves the current `pid` query param for hash-route links. */
export function withPid(path: string): string {
  const pid = readPidFromUrl();
  if (!pid) return path;
  return path.includes("?") ? `${path}&pid=${pid}` : `${path}?pid=${pid}`;
}
