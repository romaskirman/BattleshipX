import type { ShipConfigEntry } from "@shared/game-types";
import { totalShipCount } from "@shared/game-types";

export type Orientation = "h" | "v";

export interface Ship {
  id: string;
  size: number;
  x: number;
  y: number;
  orientation: Orientation;
  cells: string[]; // "x,y" keys
  hits: Set<string>;
}

export interface PlacementInput {
  size: number;
  x: number;
  y: number;
  orientation: Orientation;
}

export interface BoardState {
  boardSize: number;
  ships: Ship[];
  shotsAgainst: Map<string, "hit" | "miss">; // shots the OPPONENT has fired onto this board
}

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function shipCells(ship: PlacementInput): { x: number; y: number }[] {
  const cells: { x: number; y: number }[] = [];
  for (let i = 0; i < ship.size; i++) {
    cells.push(
      ship.orientation === "h" ? { x: ship.x + i, y: ship.y } : { x: ship.x, y: ship.y + i },
    );
  }
  return cells;
}

function neighbors(x: number, y: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      out.push({ x: x + dx, y: y + dy });
    }
  }
  return out;
}

/**
 * Validates a full fleet placement against the board bounds, the required
 * fleet composition, overlaps, and (optionally) the "ships can't touch" rule.
 */
export function validatePlacement(
  boardSize: number,
  fleetConfig: ShipConfigEntry[],
  placements: PlacementInput[],
  allowAdjacent: boolean,
): { ok: true } | { ok: false; reason: string } {
  const expectedCount = totalShipCount(fleetConfig);
  if (placements.length !== expectedCount) {
    return { ok: false, reason: `Ожидается ${expectedCount} кораблей, получено ${placements.length}.` };
  }

  const sizeCounts = new Map<number, number>();
  for (const p of placements) {
    sizeCounts.set(p.size, (sizeCounts.get(p.size) || 0) + 1);
  }
  for (const entry of fleetConfig) {
    if ((sizeCounts.get(entry.size) || 0) !== entry.count) {
      return { ok: false, reason: `Неверное количество кораблей длиной ${entry.size}.` };
    }
  }

  const occupied = new Set<string>();
  const buffer = new Set<string>();

  for (const p of placements) {
    if (p.size < 1) return { ok: false, reason: "Некорректная длина корабля." };
    const cells = shipCells(p);
    for (const c of cells) {
      if (c.x < 0 || c.y < 0 || c.x >= boardSize || c.y >= boardSize) {
        return { ok: false, reason: "Корабль выходит за пределы поля." };
      }
      const key = cellKey(c.x, c.y);
      if (occupied.has(key)) {
        return { ok: false, reason: "Корабли перекрываются." };
      }
      if (!allowAdjacent && buffer.has(key)) {
        return { ok: false, reason: "Корабли не могут соприкасаться." };
      }
    }
    for (const c of cells) {
      occupied.add(cellKey(c.x, c.y));
      if (!allowAdjacent) {
        for (const n of neighbors(c.x, c.y)) buffer.add(cellKey(n.x, n.y));
      }
    }
  }

  return { ok: true };
}

export function buildBoard(
  boardSize: number,
  placements: PlacementInput[],
): BoardState {
  const ships: Ship[] = placements.map((p, idx) => ({
    id: `ship-${idx}`,
    size: p.size,
    x: p.x,
    y: p.y,
    orientation: p.orientation,
    cells: shipCells(p).map((c) => cellKey(c.x, c.y)),
    hits: new Set(),
  }));
  return { boardSize, ships, shotsAgainst: new Map() };
}

/** Random valid fleet placement — used for the "Randomize" button and bots/fallbacks. */
export function randomPlacement(
  boardSize: number,
  fleetConfig: ShipConfigEntry[],
  allowAdjacent: boolean,
): PlacementInput[] {
  const ships = fleetConfig.flatMap((entry) => Array(entry.count).fill(entry.size)) as number[];
  // Place longer ships first — much less likely to paint itself into a corner.
  ships.sort((a, b) => b - a);

  for (let attempt = 0; attempt < 500; attempt++) {
    const placements: PlacementInput[] = [];
    let failed = false;
    for (const size of ships) {
      let placed = false;
      for (let tries = 0; tries < 200; tries++) {
        const orientation: Orientation = Math.random() < 0.5 ? "h" : "v";
        const maxX = orientation === "h" ? boardSize - size : boardSize - 1;
        const maxY = orientation === "v" ? boardSize - size : boardSize - 1;
        if (maxX < 0 || maxY < 0) continue;
        const x = Math.floor(Math.random() * (maxX + 1));
        const y = Math.floor(Math.random() * (maxY + 1));
        const candidate = { size, x, y, orientation };
        const check = validatePlacement(
          boardSize,
          summarizeSizes([...placements, candidate]),
          [...placements, candidate],
          allowAdjacent,
        );
        if (check.ok) {
          placements.push(candidate);
          placed = true;
          break;
        }
      }
      if (!placed) {
        failed = true;
        break;
      }
    }
    if (!failed) return placements;
  }
  throw new Error("Не удалось случайно расставить флот — попробуйте уменьшить количество кораблей.");
}

function summarizeSizes(placements: PlacementInput[]): ShipConfigEntry[] {
  const map = new Map<number, number>();
  for (const p of placements) map.set(p.size, (map.get(p.size) || 0) + 1);
  return Array.from(map.entries()).map(([size, count]) => ({ size, count }));
}

export interface FireOutcome {
  result: "hit" | "miss" | "sunk";
  sunkShip?: Ship;
  allSunk: boolean;
}

/** Applies a shot to `board` (the DEFENDER's board) and returns the outcome. */
export function applyShot(board: BoardState, x: number, y: number): FireOutcome {
  const key = cellKey(x, y);
  const ship = board.ships.find((s) => s.cells.includes(key));
  if (!ship) {
    board.shotsAgainst.set(key, "miss");
    return { result: "miss", allSunk: false };
  }
  ship.hits.add(key);
  board.shotsAgainst.set(key, "hit");
  const sunk = ship.cells.every((c) => ship.hits.has(c));
  const allSunk = board.ships.every((s) => s.cells.every((c) => s.hits.has(c)));
  return { result: sunk ? "sunk" : "hit", sunkShip: sunk ? ship : undefined, allSunk };
}

export function aliveShipCount(board: BoardState): number {
  return board.ships.filter((s) => !s.cells.every((c) => s.hits.has(c))).length;
}

export function alreadyShot(board: BoardState, x: number, y: number): boolean {
  return board.shotsAgainst.has(cellKey(x, y));
}
