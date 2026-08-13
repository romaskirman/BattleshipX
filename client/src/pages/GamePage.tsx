import { useEffect, useMemo, useState } from "react";
import { useLocation, useParams, Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Board, type CellVisual } from "@/components/Board";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { usePlayer } from "@/context/PlayerContext";
import { useGameSocket } from "@/hooks/useGameSocket";
import { useToast } from "@/hooks/use-toast";
import { buildOwnBoardCells, buildTargetBoardCells } from "@/lib/boardView";
import { canPlaceShip, shipCellCoords } from "@/lib/placementPreview";
import type { PlacementInput } from "@/lib/game-view-types";
import type { Orientation, ShipConfigEntry } from "@shared/game-types";
import {
  Copy,
  Check,
  Loader2,
  RotateCw,
  Shuffle,
  Trash2,
  Crosshair,
  Clock,
  Trophy,
  Skull,
  Wifi,
  WifiOff,
  ArrowLeft,
  Swords,
  Flag,
} from "lucide-react";
import { cn } from "@/lib/utils";

export default function GamePage() {
  const { code } = useParams<{ code: string }>();
  const { player, isLoading } = usePlayer();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const gameCode = (code ?? "").toUpperCase();

  useEffect(() => {
    if (!isLoading && !player) navigate("/");
  }, [isLoading, player, navigate]);

  const { state, error, connected, place, randomize, fire, leave, requestRematch, clearError } = useGameSocket({
    code: gameCode,
    playerId: player?.id,
    onRematchReady: (newCode) => navigate(`/game/${newCode}`),
    onOpponentLeft: () => toast({ title: "Соперник покинул игру", description: "Партия завершена." }),
    onTurnTimeout: () => toast({ title: "Время истекло", description: "Ход передан сопернику." }),
  });

  useEffect(() => {
    if (error) {
      toast({ variant: "destructive", title: "Ошибка", description: error });
      clearError();
    }
  }, [error, toast, clearError]);

  if (!player) return null;

  if (!state) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        <p>Подключаемся к игре {gameCode}...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-card/60 backdrop-blur sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/lobby" className="flex items-center gap-2" data-testid="link-home">
            <Logo className="h-6 w-6 text-primary" />
            <span className="font-display font-bold hidden sm:inline">Battleship Command</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <Badge variant="outline" className="font-mono" data-testid="badge-game-code">
              {gameCode}
            </Badge>
            <ConnectionPill connected={connected} />
            <ThemeToggle />
            {(state.status === "placement" || state.status === "battle" || (state.status === "waiting" && state.opponent)) && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" data-testid="button-surrender">
                    <Flag className="h-4 w-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Покинуть партию?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {state.status === "battle"
                        ? "Если вы уйдёте сейчас, вам будет засчитано поражение, а победа — сопернику."
                        : "Партия будет отменена для обоих игроков."}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel data-testid="button-surrender-cancel">Остаться</AlertDialogCancel>
                    <AlertDialogAction
                      data-testid="button-surrender-confirm"
                      onClick={() => {
                        leave();
                        navigate("/lobby");
                      }}
                    >
                      Покинуть
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {state.status === "waiting" && <WaitingRoom code={gameCode} />}
        {(state.status === "placement" || (state.status === "waiting" && state.opponent)) && (
          <PlacementRoom state={state} place={place} randomize={randomize} />
        )}
        {state.status === "battle" && <BattleRoom state={state} fire={fire} />}
        {(state.status === "finished" || state.status === "abandoned") && (
          <FinishedRoom state={state} requestRematch={requestRematch} onLeave={() => { leave(); navigate("/lobby"); }} />
        )}
      </main>
    </div>
  );
}

function ConnectionPill({ connected }: { connected: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-full",
        connected ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive",
      )}
      data-testid="text-connection-status"
    >
      {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
      {connected ? "На связи" : "Переподключение..."}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Waiting for opponent
// ---------------------------------------------------------------------------

function WaitingRoom({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const inviteUrl = useMemo(() => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#/join/${code}`;
  }, [code]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable — the input below is selectable manually.
    }
  }

  return (
    <div className="max-w-lg mx-auto text-center py-8">
      <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-5">
        <Swords className="h-7 w-7 text-primary" />
      </div>
      <h1 className="font-display text-2xl font-bold mb-2">Ждём соперника</h1>
      <p className="text-muted-foreground mb-6">
        Отправьте эту ссылку тому, с кем хотите сыграть. Как только он перейдёт по ней — начнётся расстановка кораблей.
      </p>
      <div className="flex gap-2">
        <Input readOnly value={inviteUrl} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" data-testid="input-invite-link" />
        <Button onClick={copy} variant={copied ? "default" : "outline"} data-testid="button-copy-invite">
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground mt-4">
        Или попросите соперника открыть лобби и вставить код: <span className="font-mono font-semibold">{code}</span>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Placement
// ---------------------------------------------------------------------------

function fleetRemaining(shipConfig: ShipConfigEntry[], placed: PlacementInput[]) {
  const placedCounts = new Map<number, number>();
  for (const p of placed) placedCounts.set(p.size, (placedCounts.get(p.size) || 0) + 1);
  return shipConfig
    .map((entry) => ({ size: entry.size, remaining: entry.count - (placedCounts.get(entry.size) || 0) }))
    .sort((a, b) => b.size - a.size);
}

function PlacementRoom({
  state,
  place,
  randomize,
}: {
  state: import("@/lib/game-view-types").GameStateView;
  place: (p: PlacementInput[]) => void;
  randomize: () => Promise<PlacementInput[]>;
}) {
  const [placed, setPlaced] = useState<PlacementInput[]>([]);
  const [orientation, setOrientation] = useState<Orientation>("h");
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [randomizing, setRandomizing] = useState(false);

  const youReady = state.you?.ready ?? false;
  const remaining = useMemo(() => fleetRemaining(state.shipConfig, placed), [state.shipConfig, placed]);
  const armedSize = remaining.find((r) => r.remaining > 0)?.size ?? null;
  const totalNeeded = state.shipConfig.reduce((s, c) => s + c.count, 0);
  const doneCount = placed.length;

  const previewCells = useMemo(() => {
    if (!armedSize || !hover) return null;
    return shipCellCoords({ size: armedSize, x: hover.x, y: hover.y, orientation });
  }, [armedSize, hover, orientation]);

  const previewValid = useMemo(() => {
    if (!armedSize || !hover) return false;
    return canPlaceShip(
      state.boardSize,
      placed,
      { size: armedSize, x: hover.x, y: hover.y, orientation },
      state.allowAdjacent,
    );
  }, [armedSize, hover, orientation, placed, state.boardSize, state.allowAdjacent]);

  const grid: CellVisual[][] = useMemo(() => {
    const g: CellVisual[][] = Array.from({ length: state.boardSize }, () =>
      Array<CellVisual>(state.boardSize).fill("empty"),
    );
    for (const p of placed) {
      for (const c of shipCellCoords(p)) {
        if (g[c.y]?.[c.x] !== undefined) g[c.y][c.x] = "ship";
      }
    }
    if (!youReady && previewCells) {
      for (const c of previewCells) {
        if (g[c.y]?.[c.x] !== undefined) g[c.y][c.x] = previewValid ? "preview-valid" : "preview-invalid";
      }
    }
    return g;
  }, [placed, previewCells, previewValid, state.boardSize, youReady]);

  function handleCellClick(x: number, y: number) {
    if (youReady) return;
    // Remove ship if clicking an already-placed one.
    const hit = placed.find((p) => shipCellCoords(p).some((c) => c.x === x && c.y === y));
    if (hit) {
      setPlaced((prev) => prev.filter((p) => p !== hit));
      return;
    }
    if (!armedSize) return;
    const candidate: PlacementInput = { size: armedSize, x, y, orientation };
    if (canPlaceShip(state.boardSize, placed, candidate, state.allowAdjacent)) {
      setPlaced((prev) => [...prev, candidate]);
    }
  }

  async function handleRandomize() {
    setRandomizing(true);
    try {
      const result = await randomize();
      setPlaced(result);
    } finally {
      setRandomizing(false);
    }
  }

  function handleReady() {
    if (doneCount !== totalNeeded) return;
    place(placed);
  }

  if (youReady) {
    return (
      <div className="max-w-lg mx-auto text-center py-6">
        <h1 className="font-display text-xl font-bold mb-1">Флот расставлен</h1>
        <p className="text-muted-foreground mb-6">
          {state.opponent
            ? `Ждём, пока ${state.opponent.displayName} расставит свой флот...`
            : "Ждём соперника..."}
        </p>
        <Board size={state.boardSize} cells={buildOwnBoardCells(state.boardSize, state.you?.board)} variant="own" />
      </div>
    );
  }

  return (
    <div className="grid lg:grid-cols-[1fr_260px] gap-6 items-start">
      <div className="flex flex-col items-center">
        <h1 className="font-display text-xl font-bold mb-1 self-start">Расставьте флот</h1>
        <p className="text-sm text-muted-foreground mb-4 self-start">
          Кликните на поле, чтобы поставить корабль. Клик по кораблю — убрать его.
        </p>
        <Board
          size={state.boardSize}
          cells={grid}
          interactive
          variant="own"
          onCellClick={handleCellClick}
          onCellEnter={(x, y) => setHover({ x, y })}
          onCellLeave={() => setHover(null)}
        />
      </div>

      <div className="space-y-4">
        <div className="bg-card border border-card-border rounded-xl p-4">
          <p className="text-sm font-medium mb-3">Осталось поставить</p>
          <div className="flex flex-wrap gap-2 mb-4">
            {remaining.map((r) => (
              <Badge
                key={r.size}
                variant={r.remaining > 0 ? "secondary" : "outline"}
                className={cn(r.size === armedSize && r.remaining > 0 && "ring-2 ring-primary")}
                data-testid={`badge-remaining-${r.size}`}
              >
                {"█".repeat(r.size)} ×{r.remaining}
              </Badge>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => setOrientation((o) => (o === "h" ? "v" : "h"))}
              data-testid="button-rotate"
            >
              <RotateCw className="h-4 w-4" />
              {orientation === "h" ? "Горизонт." : "Вертик."}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPlaced([])}
              disabled={placed.length === 0}
              data-testid="button-clear-placement"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          <Button
            variant="secondary"
            className="w-full mt-2"
            onClick={handleRandomize}
            disabled={randomizing}
            data-testid="button-randomize"
          >
            {randomizing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shuffle className="h-4 w-4" />}
            Случайная расстановка
          </Button>
        </div>

        <Button
          size="lg"
          className="w-full"
          disabled={doneCount !== totalNeeded}
          onClick={handleReady}
          data-testid="button-ready"
        >
          Готов к бою ({doneCount}/{totalNeeded})
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Battle
// ---------------------------------------------------------------------------

function BattleRoom({
  state,
  fire,
}: {
  state: import("@/lib/game-view-types").GameStateView;
  fire: (x: number, y: number) => void;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!state.turnDeadline) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [state.turnDeadline]);

  const secondsLeft = state.turnDeadline ? Math.max(0, Math.ceil((state.turnDeadline - now) / 1000)) : null;

  const targetGrid = useMemo(
    () => buildTargetBoardCells(state.boardSize, state.opponent?.target),
    [state.boardSize, state.opponent],
  );
  const ownGrid = useMemo(() => buildOwnBoardCells(state.boardSize, state.you?.board), [state.boardSize, state.you]);

  function handleFire(x: number, y: number) {
    if (!state.isYourTurn) return;
    if (targetGrid[y]?.[x] !== "empty") return;
    fire(x, y);
  }

  const lastMove = state.moveLog[0];
  const lastMoveWasMine = lastMove && lastMove.playerId === state.you?.id;

  return (
    <div className="space-y-6">
      <div
        className={cn(
          "rounded-xl border p-4 flex items-center justify-between gap-4 flex-wrap",
          state.isYourTurn ? "border-primary bg-primary/10" : "border-border bg-card",
        )}
        data-testid="banner-turn-indicator"
      >
        <div className="flex items-center gap-2">
          <Crosshair className={cn("h-5 w-5", state.isYourTurn ? "text-primary" : "text-muted-foreground")} />
          <p className="font-semibold">
            {state.isYourTurn ? "Ваш ход — открывайте огонь!" : `Ход соперника: ${state.opponent?.displayName}`}
          </p>
          {state.salvoMode && (
            <Badge variant="outline" data-testid="badge-shots-remaining">
              выстрелов: {state.shotsRemaining}
            </Badge>
          )}
        </div>
        {secondsLeft !== null && (
          <span
            className={cn(
              "flex items-center gap-1.5 text-sm font-mono",
              secondsLeft <= 10 ? "text-destructive" : "text-muted-foreground",
            )}
            data-testid="text-turn-timer"
          >
            <Clock className="h-4 w-4" />
            {secondsLeft}s
          </span>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr] items-start">
        <div className="flex flex-col items-center">
          <p className="text-sm font-medium text-muted-foreground mb-2 self-start">
            Поле соперника — {state.opponent?.displayName} ({state.opponent?.shipsAlive ?? 0} кор. на плаву)
          </p>
          <Board
            size={state.boardSize}
            cells={targetGrid}
            interactive={state.isYourTurn}
            variant="target"
            scale="lg"
            onCellClick={handleFire}
            animatedKey={lastMoveWasMine ? `${lastMove.x},${lastMove.y}` : null}
          />
        </div>

        <div className="flex flex-col items-center">
          <p className="text-sm font-medium text-muted-foreground mb-2 self-start">
            Ваше поле ({state.you?.shipsAlive ?? 0} кор. на плаву)
          </p>
          <Board
            size={state.boardSize}
            cells={ownGrid}
            variant="own"
            scale="md"
            animatedKey={!lastMoveWasMine && lastMove ? `${lastMove.x},${lastMove.y}` : null}
          />
        </div>
      </div>

      <div className="bg-card border border-card-border rounded-xl p-4">
        <p className="text-sm font-medium mb-2">Журнал боя</p>
        <div className="space-y-1 max-h-32 overflow-y-auto text-sm" data-testid="list-move-log">
          {state.moveLog.length === 0 && <p className="text-muted-foreground text-xs">Выстрелов пока не было.</p>}
          {state.moveLog.slice(0, 12).map((m, i) => (
            <div key={i} className="flex items-center gap-2 text-muted-foreground">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  m.result === "miss" ? "bg-muted-foreground" : m.result === "hit" ? "bg-destructive" : "bg-accent",
                )}
              />
              <span>
                {m.playerId === state.you?.id ? "Вы" : state.opponent?.displayName}:{" "}
                {m.result === "miss" ? "промах" : m.result === "hit" ? "попадание" : "корабль потоплен"} по клетке{" "}
                {String.fromCharCode(65 + m.x)}
                {m.y + 1}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Finished
// ---------------------------------------------------------------------------

function FinishedRoom({
  state,
  requestRematch,
  onLeave,
}: {
  state: import("@/lib/game-view-types").GameStateView;
  requestRematch: () => void;
  onLeave: () => void;
}) {
  const abandoned = state.winnerId === null;
  const youWon = state.youWon;
  const youRequested = state.rematchRequestedBy === state.you?.id;
  const opponentRequested = !!state.rematchRequestedBy && !youRequested;

  return (
    <div className="max-w-lg mx-auto text-center py-8">
      <div
        className={cn(
          "h-20 w-20 rounded-2xl flex items-center justify-center mx-auto mb-5",
          youWon ? "bg-accent/15" : "bg-destructive/10",
        )}
      >
        {youWon ? <Trophy className="h-9 w-9 text-accent" /> : <Skull className="h-9 w-9 text-destructive" />}
      </div>
      <h1 className="font-display text-3xl font-bold mb-2" data-testid="text-game-result">
        {abandoned ? "Партия прервана" : youWon ? "Победа!" : "Поражение"}
      </h1>
      <p className="text-muted-foreground mb-6">
        {abandoned
          ? "Соперник покинул игру до её завершения."
          : youWon
            ? "Флот противника пущен на дно."
            : "Ваш флот пущен на дно."}
      </p>

      <div className="grid grid-cols-2 gap-3 mb-8 text-sm">
        <div className="bg-card border border-card-border rounded-lg p-3">
          <p className="text-muted-foreground text-xs">Ваши выстрелы</p>
          <p className="font-semibold text-lg">
            {state.you?.shotsHit ?? 0}/{state.you?.shotsFired ?? 0}
          </p>
        </div>
        <div className="bg-card border border-card-border rounded-lg p-3">
          <p className="text-muted-foreground text-xs">Выстрелы соперника</p>
          <p className="font-semibold text-lg">
            {state.opponent?.shotsHit ?? 0}/{state.opponent?.shotsFired ?? 0}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {!abandoned && (
          <Button size="lg" onClick={requestRematch} disabled={youRequested} data-testid="button-rematch">
            {youRequested ? "Ждём соперника..." : opponentRequested ? "Соперник хочет реванш — подтвердить" : "Реванш"}
          </Button>
        )}
        <Button variant="outline" size="lg" onClick={onLeave} data-testid="button-back-to-lobby">
          <ArrowLeft className="h-4 w-4" />
          В лобби
        </Button>
      </div>
    </div>
  );
}
