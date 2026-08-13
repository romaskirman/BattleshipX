import type { ShipConfigEntry, GameStatus } from "./schema";

export type { ShipConfigEntry, GameStatus };

export const BOARD_SIZE_MIN = 6;
export const BOARD_SIZE_MAX = 14;

export interface FleetPreset {
  id: string;
  label: string;
  description: string;
  boardSize: number;
  ships: ShipConfigEntry[];
}

// Computes the fleet composition for a given board size, anchored on the
// standard 10x10 fleet (4 single-deck, 3 two-deck, 2 three-deck, 1 four-deck
// = 10 ships). For board sizes above 10, every ship type gains one extra
// hull per size step. For board size 9, every ship type loses exactly one
// hull (4-3-2-1 -> 3-2-1-0). Below 9, hulls are removed one at a time,
// always taking from the largest surviving ship type first.
export function computeFleetForBoardSize(boardSize: number): ShipConfigEntry[] {
  const counts: Record<number, number> = { 1: 4, 2: 3, 3: 2, 4: 1 };

  if (boardSize >= 10) {
    const diff = boardSize - 10;
    for (const d of [1, 2, 3, 4]) counts[d] += diff;
  } else {
    // Step down from 10 to boardSize==9 first: every type loses one hull.
    for (const d of [1, 2, 3, 4]) counts[d] = Math.max(0, counts[d] - 1);
    // Then remove one hull at a time for each further step below 9,
    // always from the largest ship type that still has hulls remaining.
    let stepsToRemove = 9 - boardSize;
    while (stepsToRemove > 0) {
      let removed = false;
      for (const d of [4, 3, 2, 1]) {
        if (counts[d] > 0) {
          counts[d] -= 1;
          removed = true;
          break;
        }
      }
      stepsToRemove -= 1;
      if (!removed) break;
    }
  }

  return [4, 3, 2, 1]
    .map((size) => ({ size, count: counts[size] }))
    .filter((s) => s.count > 0);
}

// Presets shown in the "create game" wizard. Custom mode lets the host
// tweak counts per ship length directly.
export const FLEET_PRESETS: FleetPreset[] = [
  {
    id: "classic",
    label: "Классика",
    description: "Стандартный флот Морского боя — 10 кораблей на поле 10×10.",
    boardSize: 10,
    ships: computeFleetForBoardSize(10),
  },
  {
    id: "skirmish",
    label: "Скоротечный бой",
    description: "Компактное поле 8×8, флот поменьше — быстрая партия.",
    boardSize: 8,
    ships: computeFleetForBoardSize(8),
  },
  {
    id: "armada",
    label: "Армада",
    description: "Большое поле 12×12 и внушительный флот для долгого сражения.",
    boardSize: 12,
    ships: computeFleetForBoardSize(12),
  },
];

export interface GameSettings {
  boardSize: number;
  shipConfig: ShipConfigEntry[];
  allowAdjacent: boolean;
  salvoMode: boolean;
  extraTurnOnHit: boolean;
  turnTimerSec: number | null;
  isPublic: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  boardSize: 10,
  shipConfig: computeFleetForBoardSize(10),
  allowAdjacent: true,
  salvoMode: false,
  extraTurnOnHit: true,
  turnTimerSec: 60,
  isPublic: true,
};

export type Orientation = "h" | "v";

export interface ShipPlacement {
  id: string;
  size: number;
  x: number;
  y: number;
  orientation: Orientation;
}

export type CellState = "empty" | "ship" | "hit" | "miss" | "sunk";

export interface PublicPlayerInfo {
  id: string;
  displayName: string;
}

export interface LobbyGameSummary {
  code: string;
  host: PublicPlayerInfo;
  boardSize: number;
  shipConfig: ShipConfigEntry[];
  status: GameStatus;
  createdAt: string;
}

export interface ShotResult {
  x: number;
  y: number;
  playerId: string; // who fired
  result: "hit" | "miss" | "sunk";
  sunkShip?: { id: string; size: number; cells: { x: number; y: number }[] };
  nextTurn: string | null;
  gameOver: boolean;
  winnerId?: string;
}

export interface PlayerStats {
  id: string;
  displayName: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  shotsFired: number;
  shotsHit: number;
  shipsSunk: number;
  shipsLost: number;
  accuracy: number;
  winRate: number;
}

export function totalShipCells(config: ShipConfigEntry[]): number {
  return config.reduce((sum, s) => sum + s.size * s.count, 0);
}

export function totalShipCount(config: ShipConfigEntry[]): number {
  return config.reduce((sum, s) => sum + s.count, 0);
}

// Loose validation shared by client (instant feedback) and server (source of truth).
export function validateFleetConfig(
  boardSize: number,
  config: ShipConfigEntry[],
): { ok: true } | { ok: false; reason: string } {
  if (boardSize < BOARD_SIZE_MIN || boardSize > BOARD_SIZE_MAX) {
    return { ok: false, reason: `Размер поля должен быть от ${BOARD_SIZE_MIN} до ${BOARD_SIZE_MAX}.` };
  }
  if (!config.length) return { ok: false, reason: "Нужен хотя бы один корабль." };
  for (const s of config) {
    if (s.size < 1 || s.size > boardSize) {
      return { ok: false, reason: `Корабль длиной ${s.size} не помещается на поле.` };
    }
    if (s.count < 0 || s.count > 8) {
      return { ok: false, reason: "Некорректное количество кораблей." };
    }
  }
  const cells = totalShipCells(config);
  const capacity = boardSize * boardSize;
  if (cells > capacity * 0.6) {
    return { ok: false, reason: "Слишком много кораблей для этого размера поля." };
  }
  if (totalShipCount(config) < 1) {
    return { ok: false, reason: "Нужен хотя бы один корабль." };
  }
  return { ok: true };
}
