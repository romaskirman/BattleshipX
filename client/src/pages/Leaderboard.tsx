import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/context/PlayerContext";
import type { PlayerStats } from "@shared/game-types";
import { ArrowLeft, Trophy, Medal } from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function Leaderboard() {
  const { player } = usePlayer();
  const { data, isLoading } = useQuery<PlayerStats[]>({ queryKey: ["/api/leaderboard"] });

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-card/60 backdrop-blur sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/lobby">
              <Button variant="ghost" size="icon" data-testid="button-back">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <Logo className="h-6 w-6 text-primary" />
            <h1 className="font-display font-bold text-lg">Таблица лидеров</h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-14 rounded-lg" />
            ))}
          </div>
        ) : !data || data.length === 0 ? (
          <div className="text-center text-muted-foreground py-16">
            <Trophy className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p>Пока никто не сыграл ни одной партии.</p>
          </div>
        ) : (
          <div className="bg-card border border-card-border rounded-xl overflow-hidden">
            <div className="grid grid-cols-[2rem_1fr_auto_auto_auto] gap-3 px-4 py-3 text-xs font-medium text-muted-foreground border-b border-border">
              <span>#</span>
              <span>Игрок</span>
              <span className="text-right">Победы</span>
              <span className="text-right hidden sm:block">Точность</span>
              <span className="text-right">Игр</span>
            </div>
            {data.map((row, i) => (
              <div
                key={row.id}
                className={cn(
                  "grid grid-cols-[2rem_1fr_auto_auto_auto] gap-3 px-4 py-3 items-center border-b border-border last:border-0",
                  row.id === player?.id && "bg-primary/5",
                )}
                data-testid={`row-leaderboard-${row.id}`}
              >
                <span className="text-sm text-muted-foreground flex items-center gap-1">
                  {i < 3 ? <Medal className={cn("h-4 w-4", medalColor(i))} /> : i + 1}
                </span>
                <span className="font-medium truncate">{row.displayName}</span>
                <span className="text-right font-semibold">{row.wins}</span>
                <span className="text-right text-muted-foreground hidden sm:block">{row.accuracy}%</span>
                <span className="text-right text-muted-foreground">{row.gamesPlayed}</span>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function medalColor(i: number) {
  if (i === 0) return "text-accent";
  if (i === 1) return "text-muted-foreground";
  return "text-[hsl(20_50%_45%)]";
}
