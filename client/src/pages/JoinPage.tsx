import { useEffect, useState } from "react";
import { useLocation, useParams, Link } from "wouter";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePlayer } from "@/context/PlayerContext";
import { apiRequest } from "@/lib/queryClient";
import { Loader2, AlertTriangle, Anchor } from "lucide-react";

export default function JoinPage() {
  const { code } = useParams<{ code: string }>();
  const { player, identify } = usePlayer();
  const [, navigate] = useLocation();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);

  const gameCode = (code ?? "").toUpperCase();

  useEffect(() => {
    if (player && !attempted) {
      setAttempted(true);
      void doJoin(player.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);

  async function doJoin(playerId: string) {
    setBusy(true);
    setError(null);
    try {
      await apiRequest("POST", `/api/games/${gameCode}/join`, { playerId });
      navigate(`/game/${gameCode}`);
    } catch (err: any) {
      setError(err?.message?.replace(/^\d+:\s*/, "") || "Не удалось присоединиться к игре.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Имя должно быть не короче 2 символов.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await identify(trimmed);
      const url = new URL(window.location.href);
      url.searchParams.set("pid", created.id);
      window.history.replaceState(window.history.state, "", url.href);
      await doJoin(created.id);
    } catch (err: any) {
      setError(err?.message?.replace(/^\d+:\s*/, "") || "Не удалось войти.");
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 relative overflow-hidden">
      <div className="absolute inset-0 sonar-grid opacity-[0.35] pointer-events-none" />
      <div className="relative z-10 w-full max-w-md">
        <div className="flex flex-col items-center text-center mb-6">
          <Logo className="h-10 w-10 text-primary mb-3" />
          <h1 className="font-display text-xl font-bold">Приглашение в бой</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Код игры:{" "}
            <span className="font-mono font-semibold text-foreground" data-testid="text-invite-code">
              {gameCode}
            </span>
          </p>
        </div>

        <div className="bg-card border border-card-border rounded-xl p-6 shadow-lg space-y-4">
          {!player ? (
            <form onSubmit={handleSubmit} className="space-y-4" data-testid="form-join-identify">
              <div className="space-y-1.5">
                <label htmlFor="join-name" className="text-sm font-medium">
                  Введите имя, чтобы присоединиться
                </label>
                <Input
                  id="join-name"
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ваше имя"
                  maxLength={24}
                  data-testid="input-join-name"
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy} data-testid="button-join-submit">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Anchor className="h-4 w-4" />}
                Присоединиться к бою
              </Button>
            </form>
          ) : busy ? (
            <div className="flex flex-col items-center gap-3 py-4 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="text-sm">Подключаемся к игре...</p>
            </div>
          ) : null}

          {error && (
            <div className="flex items-start gap-2 text-sm text-destructive" data-testid="text-join-error">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {error && (
            <Link href="/lobby">
              <Button variant="outline" className="w-full" data-testid="button-back-to-lobby">
                Вернуться в лобби
              </Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
