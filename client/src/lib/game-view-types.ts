import type { ShipConfigEntry, GameStatus, Orientation } from "@shared/game-types";

export interface PlacementInput {
  size: number;
  x: number;
  y: number;
  orientation: Orientation;
}

export interface BoardShipView {
  id: string;
  size: number;
  x: number;
  y: number;
  orientation: Orientation;
  cells: string[];
  hits: string[];
}

export interface ShotCell {
  key: string;
  v: "hit" | "miss";
}

export interface MyBoardView {
  ships: BoardShipView[];
  shotsAgainst: ShotCell[];
}

export interface SunkShipView {
  id: string;
  size: number;
  x: number;
  y: number;
  orientation: Orientation;
  cells: string[];
}

export interface TargetBoardView {
  shots: ShotCell[];
  sunkShips: SunkShipView[];
}

export interface SideView {
  id: string;
  displayName: string;
  ready: boolean;
  connected: boolean;
  shotsFired: number;
  shotsHit: number;
  shipsAlive: number | null;
  board?: MyBoardView | null;
  target?: TargetBoardView | null;
}

export interface MoveLogEntryView {
  playerId: string;
  x: number;
  y: number;
  result: "hit" | "miss" | "sunk";
  ts: number;
}

export interface GameStateView {
  code: string;
  status: GameStatus;
  boardSize: number;
  shipConfig: ShipConfigEntry[];
  allowAdjacent: boolean;
  salvoMode: boolean;
  extraTurnOnHit: boolean;
  turnTimerSec: number | null;
  isPublic: boolean;
  you: SideView | null;
  opponent: SideView | null;
  turnPlayerId: string | null;
  isYourTurn: boolean;
  shotsRemaining: number;
  turnDeadline: number | null;
  winnerId: string | null;
  youWon: boolean | null;
  moveLog: MoveLogEntryView[];
  rematchRequestedBy: string | null;
  rematchCode: string | null;
}
