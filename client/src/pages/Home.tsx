import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePlayer } from "@/context/PlayerContext";
import { Loader2, Anchor, Radar, Users } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function Home() {
  const { player, identify } = usePlayer();
  const [, navigate] = useLocation();
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Already identified (e.g. link opened with a stale ?pid=) — skip straight to lobby.
  useEffect(() => {
    if (player) {
      navigate("/lobby");
    }
  }, [player, navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Имя должно быть не короче 2 символов.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await identify(trimmed);
      const url = new URL(window.location.href);
      url.searchParams.set("pid", created.id);
      window.history.replaceState(window.history.state, "", url.href);
      navigate("/lobby");
    } catch (err: any) {
      setError(err?.message?.replace(/^\d+:\s*/, "") || "Не удалось войти. Попробуйте ещё раз.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center px-4 py-12">
      <div className="absolute top-4 right-4 z-20">
        <ThemeToggle />
      </div>
      <div className="absolute inset-0 sonar-grid opacity-[0.35] pointer-events-none" />
      <div
        className="absolute -top-40 -left-40 w-[32rem] h-[32rem] rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle, hsl(var(--primary)/0.18), transparent 70%)" }}
      />
      <div
        className="absolute -bottom-40 -right-40 w-[32rem] h-[32rem] rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle, hsl(var(--accent)/0.14), transparent 70%)" }}
      />

      <div className="relative z-10 w-full max-w-md">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="relative mb-5 h-20 w-20 flex items-center justify-center">
            <Radar className="h-20 w-20 text-primary/25 radar-sweep absolute" strokeWidth={1} />
            <Logo className="h-10 w-10 text-primary relative" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight" data-testid="text-title">
            Battleship+
          </h1>
          <p className="text-muted-foreground mt-2 text-sm max-w-sm">
            Тактический морской бой в реальном времени. Создайте флот, вызовите противника
            и потопите его прежде, чем он потопит вас.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-card border border-card-border rounded-xl p-6 shadow-lg space-y-4"
          data-testid="form-identify"
        >
          <div className="space-y-1.5">
            <label htmlFor="name" className="text-sm font-medium">
              Как вас представить?
            </label>
            <Input
              id="name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder=""
              maxLength={24}
              data-testid="input-name"
            />
            <p className="text-xs text-muted-foreground">
              Если имя занято — получите «Имя 2» и т.д.
            </p>
          </div>

          {error && (
            <p className="text-sm text-destructive" data-testid="text-error">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={submitting} data-testid="button-submit-name">
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Anchor className="h-4 w-4" />
            )}
            Выйти в море
          </Button>
        </form>

        <div className="flex items-center justify-center gap-2 mt-6 text-xs text-muted-foreground">
          <Users className="h-3.5 w-3.5" />
          <span>Сейчас на сервере проходит несколько партий одновременно</span>
        </div>
      </div>
    </div>
  );
}
