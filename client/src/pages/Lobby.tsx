import { useEffect, useMemo, useState } from "react";
import { useLocation, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/context/PlayerContext";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { PlayerStats, LobbyGameSummary } from "@shared/game-types";
import { Plus, Users, Trophy, LogOut, Radar, Target, Swords, Ticket, ArrowRight } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function Lobby() {
  const { player, forget, isLoading } = usePlayer();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!isLoading && !player) navigate("/");
  }, [isLoading, player, navigate]);

  const statsQuery = useQuery<PlayerStats>({
    queryKey: ["/api/players", player?.id, "stats"],
    enabled: !!player,
  });

  const openGamesQuery = useQuery<LobbyGameSummary[]>({
    queryKey: ["/api/games/open"],
    refetchInterval: 3000,
  });

  const stats = statsQuery.data;

  async function handleJoin(codeOverride?: string) {
    const code = (codeOverride ?? joinCode).trim().toUpperCase();
    if (!player || code.length < 4) return;
    setJoining(true);
    try {
      await apiRequest("POST", `/api/games/${code}/join`, { playerId: player.id });
      navigate(`/game/${code}`);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Не удалось присоединиться",
        description: err?.message?.replace(/^\d+:\s*/, "") || "Проверьте код игры.",
      });
    } finally {
      setJoining(false);
    }
  }

  const otherGames = useMemo(
    () => (openGamesQuery.data ?? []).filter((g) => g.host.id !== player?.id),
    [openGamesQuery.data, player],
  );

  if (!player) return null;

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-card/60 backdrop-blur sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/lobby" className="flex items-center gap-2" data-testid="link-home">
            <Logo className="h-7 w-7 text-primary" />
            <span className="font-display font-bold hidden sm:inline">Battleship Command</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/leaderboard">
              <Button variant="ghost" size="sm" data-testid="link-leaderboard">
                <Trophy className="h-4 w-4" />
                <span className="hidden sm:inline">Лидеры</span>
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                forget();
                navigate("/");
              }}
              data-testid="button-logout"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Сменить имя</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">На мостике</p>
            <h1 className="font-display text-2xl font-bold" data-testid="text-player-name">
              {player.displayName}
            </h1>
          </div>
          <div className="flex gap-3 text-sm">
            <StatPill icon={<Swords className="h-3.5 w-3.5" />} label="Побед" value={stats?.wins ?? 0} />
            <StatPill icon={<Target className="h-3.5 w-3.5" />} label="Точность" value={`${stats?.accuracy ?? 0}%`} />
            <StatPill icon={<Trophy className="h-3.5 w-3.5" />} label="Игр" value={stats?.gamesPlayed ?? 0} />
          </div>
        </section>

        <section className="grid sm:grid-cols-2 gap-4">
          <Card className="hover-elevate cursor-pointer" onClick={() => navigate("/create")} data-testid="card-create-game">
            <CardHeader>
              <div className="h-10 w-10 rounded-lg bg-primary/15 flex items-center justify-center mb-2">
                <Plus className="h-5 w-5 text-primary" />
              </div>
              <CardTitle className="text-lg">Создать игру</CardTitle>
              <CardDescription>Настройте размер поля, флот и правила — получите ссылку для соперника.</CardDescription>
            </CardHeader>
          </Card>

          <Card data-testid="card-join-game">
            <CardHeader className="pb-3">
              <div className="h-10 w-10 rounded-lg bg-accent/15 flex items-center justify-center mb-2">
                <Ticket className="h-5 w-5 text-accent" />
              </div>
              <CardTitle className="text-lg">Присоединиться по коду</CardTitle>
              <CardDescription>Вставьте код приглашения от другого игрока.</CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2">
              <Input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Например XK4P2Q"
                maxLength={8}
                className="font-mono uppercase"
                data-testid="input-join-code"
                onKeyDown={(e) => e.key === "Enter" && handleJoin()}
              />
              <Button onClick={() => handleJoin()} disabled={joining || joinCode.trim().length < 4} data-testid="button-join-code">
                <ArrowRight className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        </section>

        <Separator />

        <section>
          <div className="flex items-center gap-2 mb-4">
            <Radar className="h-4 w-4 text-primary" />
            <h2 className="font-display font-semibold text-lg">Открытые партии</h2>
            <Badge variant="secondary" data-testid="badge-open-count">
              {otherGames.length}
            </Badge>
          </div>

          {openGamesQuery.isLoading ? (
            <div className="grid sm:grid-cols-2 gap-3">
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-24 rounded-xl" />
            </div>
          ) : otherGames.length === 0 ? (
            <div className="border border-dashed border-border rounded-xl p-8 text-center text-muted-foreground" data-testid="text-no-open-games">
              <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p>Сейчас нет открытых партий в ожидании соперника.</p>
              <p className="text-sm">Создайте свою — и она появится здесь для остальных.</p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {otherGames.map((g) => (
                <Card key={g.code} className="hover-elevate" data-testid={`card-open-game-${g.code}`}>
                  <CardContent className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{g.host.displayName}</p>
                      <p className="text-xs text-muted-foreground">
                        Поле {g.boardSize}×{g.boardSize} · {totalShips(g.shipConfig)} кораблей
                      </p>
                    </div>
                    <Button size="sm" onClick={() => handleJoin(g.code)} data-testid={`button-join-${g.code}`}>
                      Играть
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function totalShips(config: { size: number; count: number }[]): number {
  return config.reduce((sum, s) => sum + s.count, 0);
}

function StatPill({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div className="flex items-center gap-1.5 bg-card border border-card-border rounded-full px-3 py-1.5">
      <span className="text-primary">{icon}</span>
      <span className="font-semibold" data-testid={`text-stat-${label}`}>
        {value}
      </span>
      <span className="text-muted-foreground text-xs hidden sm:inline">{label}</span>
    </div>
  );
}
