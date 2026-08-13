import type { Orientation } from "@shared/game-types";
import type { PlacementInput } from "@/lib/game-view-types";

export function shipCellCoords(ship: { size: number; x: number; y: number; orientation: Orientation }) {
  const cells: { x: number; y: number }[] = [];
  for (let i = 0; i < ship.size; i++) {
    cells.push(ship.orientation === "h" ? { x: ship.x + i, y: ship.y } : { x: ship.x, y: ship.y + i });
  }
  return cells;
}

function neighbors(x: number, y: number) {
  const out: { x: number; y: number }[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      out.push({ x: x + dx, y: y + dy });
    }
  }
  return out;
}

/** Client-side mirror of the server's placement validation, used for instant hover feedback. */
export function canPlaceShip(
  boardSize: number,
  existing: PlacementInput[],
  candidate: PlacementInput,
  allowAdjacent: boolean,
): boolean {
  const cells = shipCellCoords(candidate);
  const occupied = new Set<string>();
  const buffer = new Set<string>();
  for (const p of existing) {
    for (const c of shipCellCoords(p)) {
      occupied.add(`${c.x},${c.y}`);
      if (!allowAdjacent) {
        for (const n of neighbors(c.x, c.y)) buffer.add(`${n.x},${n.y}`);
      }
    }
  }
  for (const c of cells) {
    if (c.x < 0 || c.y < 0 || c.x >= boardSize || c.y >= boardSize) return false;
    const key = `${c.x},${c.y}`;
    if (occupied.has(key)) return false;
    if (!allowAdjacent && buffer.has(key)) return false;
  }
  return true;
}
