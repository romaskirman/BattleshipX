import type { Server as SocketIOServer, Socket } from "socket.io";
import type { ShipConfigEntry } from "@shared/game-types";
import {
  buildBoard,
  validatePlacement,
  applyShot,
  aliveShipCount,
  alreadyShot,
  randomPlacement,
  type BoardState,
  type PlacementInput,
} from "./gameEngine";
import * as storage from "./storage";
import type { GameSessionRow, Player } from "@shared/schema";

interface Side {
  playerId: string;
  displayName: string;
  board: BoardState | null;
  ready: boolean;
  connected: boolean;
  shotsFired: number;
  shotsHit: number;
}

export interface MoveLogEntry {
  playerId: string;
  x: number;
  y: number;
  result: "hit" | "miss" | "sunk";
  ts: number;
}

interface LiveGame {
  code: string;
  dbId: string;
  boardSize: number;
  shipConfig: ShipConfigEntry[];
  allowAdjacent: boolean;
  salvoMode: boolean;
  extraTurnOnHit: boolean;
  turnTimerSec: number | null;
  isPublic: boolean;
  status: "waiting" | "placement" | "battle" | "finished" | "abandoned";
  host: Side;
  guest: Side | null;
  turnPlayerId: string | null;
  shotsRemaining: number;
  turnDeadline: number | null;
  turnTimer: NodeJS.Timeout | null;
  winnerId: string | null;
  moveLog: MoveLogEntry[];
  rematchRequestedBy: string | null;
  rematchCode: string | null;
  createdAt: number;
}

const games = new Map<string, LiveGame>();
// Maps a socket.id -> {code, playerId} for cleanup on disconnect.
const socketMeta = new Map<string, { code: string; playerId: string }>();

let ioRef: SocketIOServer | null = null;

export function initGameManager(io: SocketIOServer) {
  ioRef = io;
  io.on("connection", (socket: Socket) => {
    socket.on("join_game", async ({ code, playerId }: { code: string; playerId: string }) => {
      try {
        const game = await getOrHydrate(code);
        if (!game) {
          socket.emit("error_msg", { message: "Игра не найдена." });
          return;
        }
        const side = sideFor(game, playerId);
        if (!side) {
          socket.emit("error_msg", { message: "Вы не участник этой игры." });
          return;
        }
        socket.join(roomName(code));
        socketMeta.set(socket.id, { code, playerId });
        side.connected = true;
        broadcastState(game);
      } catch (err) {
        console.error(err);
        socket.emit("error_msg", { message: "Не удалось подключиться к игре." });
      }
    });

    socket.on(
      "place_ships",
      async ({
        code,
        playerId,
        placements,
      }: {
        code: string;
        playerId: string;
        placements: PlacementInput[];
      }) => {
        try {
          await placeShips(code, playerId, placements);
        } catch (err: any) {
          socket.emit("error_msg", { message: err.message || "Не удалось расставить флот." });
        }
      },
    );

    socket.on(
      "randomize_ships",
      async ({ code, playerId }: { code: string; playerId: string }) => {
        try {
          const game = games.get(code);
          if (!game) return;
          const placements = randomPlacement(game.boardSize, game.shipConfig, game.allowAdjacent);
          socket.emit("random_placement", { placements });
        } catch (err: any) {
          socket.emit("error_msg", { message: err.message });
        }
      },
    );

    socket.on("fire", async ({ code, playerId, x, y }: { code: string; playerId: string; x: number; y: number }) => {
      try {
        await fire(code, playerId, x, y);
      } catch (err: any) {
        socket.emit("error_msg", { message: err.message || "Недопустимый ход." });
      }
    });

    socket.on("leave_game", async ({ code, playerId }: { code: string; playerId: string }) => {
      await forfeit(code, playerId, "left");
    });

    socket.on("request_rematch", async ({ code, playerId }: { code: string; playerId: string }) => {
      await requestRematch(code, playerId);
    });

    socket.on("disconnect", () => {
      const meta = socketMeta.get(socket.id);
      socketMeta.delete(socket.id);
      if (!meta) return;
      const game = games.get(meta.code);
      if (!game) return;
      const side = sideFor(game, meta.playerId);
      if (!side) return;
      // Only mark disconnected if no other sockets for this player remain in the room.
      const room = ioRef?.sockets.adapter.rooms.get(roomName(meta.code));
      const stillConnected = room
        ? Array.from(room).some((sid) => socketMeta.get(sid)?.playerId === meta.playerId)
        : false;
      if (!stillConnected) {
        side.connected = false;
        broadcastState(game);
      }
    });
  });
}

function roomName(code: string) {
  return `game:${code}`;
}

function sideFor(game: LiveGame, playerId: string): Side | null {
  if (game.host.playerId === playerId) return game.host;
  if (game.guest?.playerId === playerId) return game.guest;
  return null;
}

function opponentOf(game: LiveGame, playerId: string): Side | null {
  if (game.host.playerId === playerId) return game.guest;
  if (game.guest?.playerId === playerId) return game.host;
  return null;
}

export async function registerLiveGame(row: GameSessionRow, host: Player): Promise<void> {
  games.set(row.code, {
    code: row.code,
    dbId: row.id,
    boardSize: row.boardSize,
    shipConfig: row.shipConfig as ShipConfigEntry[],
    allowAdjacent: row.allowAdjacent,
    salvoMode: row.salvoMode,
    extraTurnOnHit: row.extraTurnOnHit,
    turnTimerSec: row.turnTimerSec,
    isPublic: row.isPublic,
    status: "waiting",
    host: {
      playerId: host.id,
      displayName: host.displayName,
      board: null,
      ready: false,
      connected: false,
      shotsFired: 0,
      shotsHit: 0,
    },
    guest: null,
    turnPlayerId: null,
    shotsRemaining: 0,
    turnDeadline: null,
    turnTimer: null,
    winnerId: null,
    moveLog: [],
    rematchRequestedBy: null,
    rematchCode: null,
    createdAt: Date.now(),
  });
}

export async function attachGuest(code: string, guest: Player): Promise<void> {
  const game = games.get(code);
  if (!game) return;
  game.guest = {
    playerId: guest.id,
    displayName: guest.displayName,
    board: null,
    ready: false,
    connected: false,
    shotsFired: 0,
    shotsHit: 0,
  };
  game.status = "placement";
  broadcastState(game);
}

async function getOrHydrate(code: string): Promise<LiveGame | undefined> {
  const existing = games.get(code);
  if (existing) return existing;
  // Server may have restarted, or the socket connects before the REST call
  // populated the in-memory map (rare race) — rebuild minimal state from DB.
  const row = await storage.getGameByCode(code);
  if (!row) return undefined;
  const host = await storage.getPlayer(row.hostId);
  if (!host) return undefined;
  await registerLiveGame(row, host);
  const game = games.get(code)!;
  if (row.guestId) {
    const guest = await storage.getPlayer(row.guestId);
    if (guest) {
      game.guest = {
        playerId: guest.id,
        displayName: guest.displayName,
        board: null,
        ready: false,
        connected: false,
        shotsFired: 0,
        shotsHit: 0,
      };
    }
  }
  game.status = row.status as LiveGame["status"];
  return game;
}

async function placeShips(code: string, playerId: string, placements: PlacementInput[]): Promise<void> {
  const game = games.get(code);
  if (!game) throw new Error("Игра не найдена.");
  if (game.status !== "placement" && game.status !== "waiting") {
    throw new Error("Расстановка кораблей уже завершена.");
  }
  const side = sideFor(game, playerId);
  if (!side) throw new Error("Вы не участник этой игры.");
  if (side.ready) return;

  const check = validatePlacement(game.boardSize, game.shipConfig, placements, game.allowAdjacent);
  if (!check.ok) throw new Error(check.reason);

  side.board = buildBoard(game.boardSize, placements);
  side.ready = true;
  game.status = "placement";

  if (game.host.ready && game.guest?.ready) {
    game.status = "battle";
    game.turnPlayerId = Math.random() < 0.5 ? game.host.playerId : game.guest.playerId;
    game.shotsRemaining = game.salvoMode ? aliveShipCount(sideFor(game, game.turnPlayerId)!.board!) : 1;
    await storage.setGameStatus(code, "battle");
    scheduleTurnTimer(game);
  }

  broadcastState(game);
}

function scheduleTurnTimer(game: LiveGame) {
  if (game.turnTimer) clearTimeout(game.turnTimer);
  game.turnTimer = null;
  game.turnDeadline = null;
  if (!game.turnTimerSec || game.status !== "battle") return;
  game.turnDeadline = Date.now() + game.turnTimerSec * 1000;
  game.turnTimer = setTimeout(() => {
    void handleTurnTimeout(game.code);
  }, game.turnTimerSec * 1000 + 150);
}

async function handleTurnTimeout(code: string) {
  const game = games.get(code);
  if (!game || game.status !== "battle" || !game.turnPlayerId) return;
  const opponent = opponentOf(game, game.turnPlayerId);
  if (!opponent) return;
  game.turnPlayerId = opponent.playerId;
  game.shotsRemaining = game.salvoMode ? aliveShipCount(opponent.board!) : 1;
  scheduleTurnTimer(game);
  ioRef?.to(roomName(code)).emit("turn_timeout");
  broadcastState(game);
}

async function fire(code: string, playerId: string, x: number, y: number): Promise<void> {
  const game = games.get(code);
  if (!game) throw new Error("Игра не найдена.");
  if (game.status !== "battle") throw new Error("Бой ещё не начался.");
  if (game.turnPlayerId !== playerId) throw new Error("Сейчас не ваш ход.");

  const attacker = sideFor(game, playerId);
  const defender = opponentOf(game, playerId);
  if (!attacker || !defender || !defender.board) throw new Error("Некорректное состояние игры.");
  if (x < 0 || y < 0 || x >= game.boardSize || y >= game.boardSize) throw new Error("Выстрел за пределы поля.");
  if (alreadyShot(defender.board, x, y)) throw new Error("Вы уже стреляли в эту клетку.");

  const outcome = applyShot(defender.board, x, y);
  attacker.shotsFired += 1;
  if (outcome.result !== "miss") attacker.shotsHit += 1;

  game.moveLog.unshift({ playerId, x, y, result: outcome.result, ts: Date.now() });
  game.moveLog = game.moveLog.slice(0, 40);

  if (outcome.allSunk) {
    game.status = "finished";
    game.winnerId = playerId;
    if (game.turnTimer) clearTimeout(game.turnTimer);
    game.turnPlayerId = null;
    game.turnDeadline = null;

    await storage.setGameStatus(code, "finished", { winnerId: playerId, finishedAt: new Date() });
    await storage.recordGameResult({
      winnerId: attacker.playerId,
      loserId: defender.playerId,
      winnerShotsFired: attacker.shotsFired,
      winnerShotsHit: attacker.shotsHit,
      winnerShipsLost: game.host.playerId === attacker.playerId ? shipsLost(game.host) : shipsLost(game.guest!),
      loserShotsFired: defender.shotsFired,
      loserShotsHit: defender.shotsHit,
      loserShipsLost: shipsLost(defender),
    });
    broadcastState(game);
    return;
  }

  // Turn-switching rules.
  if (game.salvoMode) {
    game.shotsRemaining -= 1;
    if (game.shotsRemaining <= 0) {
      game.turnPlayerId = defender.playerId;
      game.shotsRemaining = aliveShipCount(attacker.board!) || 1;
    }
  } else if (!game.extraTurnOnHit || outcome.result === "miss") {
    game.turnPlayerId = defender.playerId;
    game.shotsRemaining = 1;
  }
  // else: hit + extraTurnOnHit -> same player continues, shotsRemaining stays 1.

  scheduleTurnTimer(game);
  broadcastState(game);
}

function shipsLost(side: Side): number {
  if (!side.board) return 0;
  return side.board.ships.filter((s) => s.cells.every((c) => s.hits.has(c))).length;
}

async function forfeit(code: string, playerId: string, _reason: string): Promise<void> {
  const game = games.get(code);
  if (!game) return;
  const side = sideFor(game, playerId);
  const opponent = opponentOf(game, playerId);
  if (!side) return;

  if (game.status === "battle" && opponent) {
    game.status = "finished";
    game.winnerId = opponent.playerId;
    if (game.turnTimer) clearTimeout(game.turnTimer);
    await storage.setGameStatus(code, "finished", { winnerId: opponent.playerId, finishedAt: new Date() });
    await storage.recordGameResult({
      winnerId: opponent.playerId,
      loserId: side.playerId,
      winnerShotsFired: opponent.shotsFired,
      winnerShotsHit: opponent.shotsHit,
      winnerShipsLost: shipsLost(opponent),
      loserShotsFired: side.shotsFired,
      loserShotsHit: side.shotsHit,
      loserShipsLost: side.board ? side.board.ships.length : 0,
    });
  } else {
    game.status = "abandoned";
    await storage.setGameStatus(code, "abandoned");
  }
  ioRef?.to(roomName(code)).emit("opponent_left");
  broadcastState(game);
}

async function requestRematch(code: string, playerId: string): Promise<void> {
  const game = games.get(code);
  if (!game || game.status !== "finished") return;
  if (!game.rematchRequestedBy) {
    game.rematchRequestedBy = playerId;
    broadcastState(game);
    return;
  }
  if (game.rematchRequestedBy === playerId) return;

  // Both players want a rematch -> spin up a fresh game with identical settings.
  const host = await storage.getPlayer(game.host.playerId);
  const guest = game.guest ? await storage.getPlayer(game.guest.playerId) : undefined;
  if (!host || !guest) return;

  const row = await storage.createGameSession({
    hostId: host.id,
    boardSize: game.boardSize,
    shipConfig: game.shipConfig,
    allowAdjacent: game.allowAdjacent,
    salvoMode: game.salvoMode,
    extraTurnOnHit: game.extraTurnOnHit,
    turnTimerSec: game.turnTimerSec,
    isPublic: false,
  });
  await registerLiveGame(row, host);
  await storage.joinGameSession(row.code, guest.id);
  await attachGuest(row.code, guest);

  game.rematchCode = row.code;
  ioRef?.to(roomName(code)).emit("rematch_ready", { code: row.code });
  broadcastState(game);
}

function maskedState(game: LiveGame, viewerId: string) {
  const me = sideFor(game, viewerId);
  const opponent = opponentOf(game, viewerId);

  const myBoard = me?.board
    ? {
        ships: me.board.ships.map((s) => ({
          id: s.id,
          size: s.size,
          x: s.x,
          y: s.y,
          orientation: s.orientation,
          cells: s.cells,
          hits: Array.from(s.hits),
        })),
        shotsAgainst: Array.from(me.board.shotsAgainst.entries()).map(([key, v]) => ({ key, v })),
      }
    : null;

  const targetBoard = opponent?.board
    ? {
        shots: Array.from(opponent.board.shotsAgainst.entries())
          .filter(([key]) => {
            // Only include shots this viewer actually fired (shotsAgainst is
            // populated regardless of who fired, but in 1v1 it's always "me").
            return true;
          })
          .map(([key, v]) => ({ key, v })),
        sunkShips: opponent.board.ships
          .filter((s) => s.cells.every((c) => s.hits.has(c)))
          .map((s) => ({ id: s.id, size: s.size, x: s.x, y: s.y, orientation: s.orientation, cells: s.cells })),
      }
    : null;

  return {
    code: game.code,
    status: game.status,
    boardSize: game.boardSize,
    shipConfig: game.shipConfig,
    allowAdjacent: game.allowAdjacent,
    salvoMode: game.salvoMode,
    extraTurnOnHit: game.extraTurnOnHit,
    turnTimerSec: game.turnTimerSec,
    isPublic: game.isPublic,
    you: me
      ? {
          id: me.playerId,
          displayName: me.displayName,
          ready: me.ready,
          connected: me.connected,
          shotsFired: me.shotsFired,
          shotsHit: me.shotsHit,
          shipsAlive: me.board ? aliveShipCount(me.board) : null,
          board: myBoard,
        }
      : null,
    opponent: opponent
      ? {
          id: opponent.playerId,
          displayName: opponent.displayName,
          ready: opponent.ready,
          connected: opponent.connected,
          shotsFired: opponent.shotsFired,
          shotsHit: opponent.shotsHit,
          shipsAlive: opponent.board ? aliveShipCount(opponent.board) : null,
          target: targetBoard,
        }
      : null,
    turnPlayerId: game.turnPlayerId,
    isYourTurn: game.turnPlayerId === viewerId,
    shotsRemaining: game.shotsRemaining,
    turnDeadline: game.turnDeadline,
    winnerId: game.winnerId,
    youWon: game.winnerId ? game.winnerId === viewerId : null,
    moveLog: game.moveLog,
    rematchRequestedBy: game.rematchRequestedBy,
    rematchCode: game.rematchCode,
  };
}

function broadcastState(game: LiveGame) {
  if (!ioRef) return;
  const room = ioRef.sockets.adapter.rooms.get(roomName(game.code));
  if (!room) return;
  for (const socketId of room) {
    const meta = socketMeta.get(socketId);
    if (!meta) continue;
    const socket = ioRef.sockets.sockets.get(socketId);
    socket?.emit("game_state", maskedState(game, meta.playerId));
  }
}

export function getMaskedStateFor(code: string, playerId: string) {
  const game = games.get(code);
  if (!game) return null;
  return maskedState(game, playerId);
}

export function isLiveGameLoaded(code: string): boolean {
  return games.has(code);
}
