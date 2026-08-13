import type { CellVisual } from "@/components/Board";
import type { MyBoardView, TargetBoardView } from "@/lib/game-view-types";

function emptyGrid(size: number): CellVisual[][] {
  return Array.from({ length: size }, () => Array<CellVisual>(size).fill("empty"));
}

function parseKey(key: string): [number, number] {
  const [x, y] = key.split(",").map(Number);
  return [x, y];
}

/** Builds the visual grid for the player's own board (their ships + incoming shots). */
export function buildOwnBoardCells(size: number, board: MyBoardView | null | undefined): CellVisual[][] {
  const grid = emptyGrid(size);
  if (!board) return grid;

  for (const ship of board.ships) {
    const sunk = ship.cells.every((c) => ship.hits.includes(c));
    for (const cellKey of ship.cells) {
      const [x, y] = parseKey(cellKey);
      if (grid[y]?.[x] === undefined) continue;
      grid[y][x] = sunk ? "sunk" : ship.hits.includes(cellKey) ? "hit" : "ship";
    }
  }
  for (const shot of board.shotsAgainst) {
    if (shot.v !== "miss") continue;
    const [x, y] = parseKey(shot.key);
    if (grid[y]?.[x] === "empty") grid[y][x] = "miss";
  }
  return grid;
}

/** Builds the visual grid for the targeting board (shots fired at the opponent). */
export function buildTargetBoardCells(size: number, target: TargetBoardView | null | undefined): CellVisual[][] {
  const grid = emptyGrid(size);
  if (!target) return grid;

  for (const shot of target.shots) {
    const [x, y] = parseKey(shot.key);
    if (grid[y]?.[x] === undefined) continue;
    grid[y][x] = shot.v === "hit" ? "hit" : "miss";
  }
  for (const ship of target.sunkShips) {
    for (const cellKey of ship.cells) {
      const [x, y] = parseKey(cellKey);
      if (grid[y]?.[x] === undefined) continue;
      grid[y][x] = "sunk";
    }
  }
  return grid;
}
