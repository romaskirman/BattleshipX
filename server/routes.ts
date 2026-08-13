import type { Express } from "express";
import type { Server } from "node:http";
import { Server as SocketIOServer } from "socket.io";
import * as storage from "./storage";
import { validateFleetConfig, BOARD_SIZE_MIN, BOARD_SIZE_MAX } from "@shared/game-types";
import type { ShipConfigEntry } from "@shared/game-types";
import { initGameManager, registerLiveGame, attachGuest, getMaskedStateFor } from "./gameManager";

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  const io = new SocketIOServer(httpServer, {
    path: "/socket.io",
    cors: { origin: "*" },
  });
  initGameManager(io);

  // ---- Players -----------------------------------------------------------

  app.post("/api/players", async (req, res) => {
    const name = String(req.body?.name || "").trim();
    if (!name || name.length < 2) {
      return res.status(400).json({ message: "Имя должно быть не короче 2 символов." });
    }
    if (name.length > 24) {
      return res.status(400).json({ message: "Имя слишком длинное (максимум 24 символа)." });
    }
    if (!/^[\p{L}\p{N}\s\-_'.]+$/u.test(name)) {
      return res.status(400).json({ message: "Имя содержит недопустимые символы." });
    }
    const player = await storage.createPlayer(name);
    res.status(201).json(player);
  });

  app.get("/api/players/:id", async (req, res) => {
    const player = await storage.getPlayer(req.params.id);
    if (!player) return res.status(404).json({ message: "Игрок не найден." });
    await storage.touchPlayer(player.id);
    res.json(player);
  });

  app.get("/api/players/:id/stats", async (req, res) => {
    const player = await storage.getPlayer(req.params.id);
    if (!player) return res.status(404).json({ message: "Игрок не найден." });
    res.json(storage.toPlayerStats(player));
  });

  app.get("/api/leaderboard", async (_req, res) => {
    const rows = await storage.getLeaderboard(20);
    res.json(rows);
  });

  // ---- Games ---------------------------------------------------------------

  app.get("/api/games/open", async (_req, res) => {
    const rows = await storage.listPublicOpenGames();
    res.json(
      rows.map((r) => ({
        code: r.code,
        host: { id: r.hostId, displayName: r.hostName },
        boardSize: r.boardSize,
        shipConfig: r.shipConfig,
        status: r.status,
        salvoMode: r.salvoMode,
        turnTimerSec: r.turnTimerSec,
        createdAt: r.createdAt,
      })),
    );
  });

  app.post("/api/games", async (req, res) => {
    const { hostId, boardSize, shipConfig, allowAdjacent, salvoMode, extraTurnOnHit, turnTimerSec, isPublic } =
      req.body || {};

    const host = await storage.getPlayer(hostId);
    if (!host) return res.status(404).json({ message: "Игрок не найден. Обновите страницу." });

    const size = Number(boardSize);
    if (!Number.isInteger(size) || size < BOARD_SIZE_MIN || size > BOARD_SIZE_MAX) {
      return res.status(400).json({ message: `Размер поля должен быть от ${BOARD_SIZE_MIN} до ${BOARD_SIZE_MAX}.` });
    }
    const config = shipConfig as ShipConfigEntry[];
    const check = validateFleetConfig(size, config);
    if (!check.ok) return res.status(400).json({ message: check.reason });

    const row = await storage.createGameSession({
      hostId: host.id,
      boardSize: size,
      shipConfig: config,
      allowAdjacent: Boolean(allowAdjacent),
      salvoMode: Boolean(salvoMode),
      extraTurnOnHit: extraTurnOnHit !== false,
      turnTimerSec: turnTimerSec ? Number(turnTimerSec) : null,
      isPublic: isPublic !== false,
    });
    await registerLiveGame(row, host);
    res.status(201).json(row);
  });

  app.get("/api/games/:code", async (req, res) => {
    const row = await storage.getGameByCode(req.params.code);
    if (!row) return res.status(404).json({ message: "Игра с таким кодом не найдена." });
    const host = await storage.getPlayer(row.hostId);
    const guest = row.guestId ? await storage.getPlayer(row.guestId) : null;
    res.json({
      code: row.code,
      status: row.status,
      boardSize: row.boardSize,
      shipConfig: row.shipConfig,
      salvoMode: row.salvoMode,
      allowAdjacent: row.allowAdjacent,
      extraTurnOnHit: row.extraTurnOnHit,
      turnTimerSec: row.turnTimerSec,
      hostName: host?.displayName ?? "???",
      guestName: guest?.displayName ?? null,
    });
  });

  app.post("/api/games/:code/join", async (req, res) => {
    const { playerId } = req.body || {};
    const player = await storage.getPlayer(playerId);
    if (!player) return res.status(404).json({ message: "Игрок не найден. Обновите страницу." });

    const row = await storage.getGameByCode(req.params.code);
    if (!row) return res.status(404).json({ message: "Игра с таким кодом не найдена." });
    if (row.hostId === playerId) {
      return res.status(200).json(row); // host re-opening their own link
    }
    if (row.guestId && row.guestId !== playerId) {
      return res.status(409).json({ message: "В этой игре уже два участника." });
    }
    if (row.status !== "waiting" && row.guestId !== playerId) {
      return res.status(409).json({ message: "Игра уже началась." });
    }

    if (!row.guestId) {
      const updated = await storage.joinGameSession(req.params.code, playerId);
      if (!updated) return res.status(500).json({ message: "Не удалось присоединиться." });
      await attachGuest(updated.code, player);
      return res.status(200).json(updated);
    }
    res.status(200).json(row);
  });

  return httpServer;
}
