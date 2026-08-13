import { useEffect, useMemo, useState } from "react";
import { useLocation, Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePlayer } from "@/context/PlayerContext";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  FLEET_PRESETS,
  BOARD_SIZE_MIN,
  BOARD_SIZE_MAX,
  DEFAULT_SETTINGS,
  computeFleetForBoardSize,
  totalShipCells,
  totalShipCount,
  validateFleetConfig,
  type GameSettings,
} from "@shared/game-types";
import { ArrowLeft, Loader2, ShipWheel, Waves, Timer, Radio, Globe, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/ThemeToggle";

const TIMER_OPTIONS = [
  { value: "0", label: "Без ограничения" },
  { value: "30", label: "30 секунд" },
  { value: "60", label: "60 секунд" },
  { value: "120", label: "2 минуты" },
];

export default function CreateGame() {
  const { player } = usePlayer();
  const [, navigate] = useLocation();
  const { toast } = useToast();

  const [presetId, setPresetId] = useState<string>(FLEET_PRESETS[0].id);
  const [settings, setSettings] = useState<GameSettings>({ ...DEFAULT_SETTINGS });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!player) navigate("/");
  }, [player, navigate]);

  function applyPreset(id: string) {
    const preset = FLEET_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setPresetId(id);
    setSettings((s) => ({ ...s, boardSize: preset.boardSize, shipConfig: preset.ships }));
  }

  function handleBoardSizeChange(v: number) {
    setSettings((s) => ({ ...s, boardSize: v, shipConfig: computeFleetForBoardSize(v) }));
    const matchingPreset = FLEET_PRESETS.find((p) => p.boardSize === v);
    setPresetId(matchingPreset ? matchingPreset.id : "");
  }

  const cells = totalShipCells(settings.shipConfig);
  const ships = totalShipCount(settings.shipConfig);
  const capacity = settings.boardSize * settings.boardSize;
  const density = Math.round((cells / capacity) * 100);
  const validation = useMemo(
    () => validateFleetConfig(settings.boardSize, settings.shipConfig),
    [settings.boardSize, settings.shipConfig],
  );

  async function handleCreate() {
    if (!player) return;
    if (!validation.ok) {
      toast({ variant: "destructive", title: "Некорректные настройки", description: validation.reason });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest("POST", "/api/games", { hostId: player.id, ...settings });
      const row = await res.json();
      navigate(`/game/${row.code}`);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Не удалось создать игру",
        description: err?.message?.replace(/^\d+:\s*/, "") || "Попробуйте ещё раз.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (!player) return null;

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
            <h1 className="font-display font-bold text-lg">Новая игра</h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShipWheel className="h-4 w-4 text-primary" /> Флот
            </CardTitle>
            <CardDescription>Выберите готовый набор или подстройте размер поля.</CardDescription>
          </CardHeader>
          <CardContent className="grid sm:grid-cols-3 gap-3">
            {FLEET_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                data-testid={`button-preset-${preset.id}`}
                className={cn(
                  "text-left rounded-lg border p-4 transition-colors hover-elevate",
                  presetId === preset.id ? "border-primary bg-primary/10" : "border-border",
                )}
              >
                <p className="font-semibold">{preset.label}</p>
                <p className="text-xs text-muted-foreground mt-1">{preset.description}</p>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Waves className="h-4 w-4 text-primary" /> Размер поля
            </CardTitle>
            <CardDescription>
              {settings.boardSize}×{settings.boardSize} · {ships} кораблей · плотность флота {density}%
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Slider
              min={BOARD_SIZE_MIN}
              max={BOARD_SIZE_MAX}
              step={1}
              value={[settings.boardSize]}
              onValueChange={([v]) => handleBoardSizeChange(v)}
              data-testid="slider-board-size"
            />
            <div className="flex justify-between text-xs text-muted-foreground mt-2">
              <span>{BOARD_SIZE_MIN}×{BOARD_SIZE_MIN}</span>
              <span>{BOARD_SIZE_MAX}×{BOARD_SIZE_MAX}</span>
            </div>
            {!validation.ok && (
              <p className="text-sm text-destructive mt-3" data-testid="text-validation-error">
                {validation.reason}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Radio className="h-4 w-4 text-primary" /> Правила боя
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ToggleRow
              label="Корабли могут соприкасаться"
              description="Выключите для классических правил — между кораблями нужна клетка отступа."
              checked={settings.allowAdjacent}
              onChange={(v) => setSettings((s) => ({ ...s, allowAdjacent: v }))}
              testId="switch-allow-adjacent"
            />
            <ToggleRow
              label="Режим залпа"
              description="Число выстрелов за ход равно числу живых кораблей — динамичнее и быстрее."
              checked={settings.salvoMode}
              onChange={(v) => setSettings((s) => ({ ...s, salvoMode: v }))}
              testId="switch-salvo-mode"
            />
            <ToggleRow
              label="Доп. ход при попадании"
              description="Попал — стреляй снова. Отключено автоматически в режиме залпа."
              checked={settings.extraTurnOnHit}
              disabled={settings.salvoMode}
              onChange={(v) => setSettings((s) => ({ ...s, extraTurnOnHit: v }))}
              testId="switch-extra-turn"
            />

            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-2">
                <Timer className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Таймер на ход</p>
                  <p className="text-xs text-muted-foreground">Если время истекло — ход переходит сопернику.</p>
                </div>
              </div>
              <Select
                value={String(settings.turnTimerSec ?? 0)}
                onValueChange={(v) => setSettings((s) => ({ ...s, turnTimerSec: v === "0" ? null : Number(v) }))}
              >
                <SelectTrigger className="w-40" data-testid="select-turn-timer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIMER_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <ToggleRow
              label={settings.isPublic ? "Публичная игра" : "Приватная игра"}
              description={
                settings.isPublic
                  ? "Появится в открытом лобби — присоединится любой желающий."
                  : "Скрыта из лобби — только по ссылке-приглашению."
              }
              checked={settings.isPublic}
              onChange={(v) => setSettings((s) => ({ ...s, isPublic: v }))}
              testId="switch-is-public"
              icon={settings.isPublic ? <Globe className="h-4 w-4 text-muted-foreground" /> : <Lock className="h-4 w-4 text-muted-foreground" />}
            />
          </CardContent>
        </Card>

        <Button
          size="lg"
          className="w-full"
          onClick={handleCreate}
          disabled={submitting || !validation.ok}
          data-testid="button-create-game"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Создать игру и получить ссылку
        </Button>
      </main>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  testId,
  disabled,
  icon,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  testId: string;
  disabled?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-2">
        {icon}
        <div>
          <p className="text-sm font-medium">{label}</p>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} data-testid={testId} />
    </div>
  );
}
