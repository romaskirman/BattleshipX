import { nanoid } from "nanoid";
import { eq, desc, or, sql } from "drizzle-orm";
import { db } from "./db";
import { players, gameSessions, type Player, type GameSessionRow } from "@shared/schema";
import type { ShipConfigEntry, PlayerStats } from "@shared/game-types";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I to avoid confusion

function isUniqueViolation(err: any): boolean {
  return err?.code === "23505" || err?.cause?.code === "23505";
}

function generateCode(length = 6): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

/**
 * Creates a new player row, resolving name collisions by suffixing
 * " 2", " 3", ... onto the requested base name. Retries against the unique
 * constraint so concurrent sign-ups never collide.
 */
export async function createPlayer(rawName: string): Promise<Player> {
  const baseName = rawName.trim().replace(/\s+/g, " ").slice(0, 24) || "Admiral";

  for (let attempt = 0; attempt < 50; attempt++) {
    const suffix = attempt === 0 ? "" : ` ${attempt + 1}`;
    const displayName = `${baseName}${suffix}`;
    try {
      const [row] = await db
        .insert(players)
        .values({ id: nanoid(12), displayName, baseName })
        .returning();
      return row;
    } catch (err: any) {
      if (isUniqueViolation(err)) continue; // unique_violation -> try next suffix
      throw err;
    }
  }
  throw new Error("Не удалось подобрать свободное имя, попробуйте другое.");
}

export async function getPlayer(id: string): Promise<Player | undefined> {
  const [row] = await db.select().from(players).where(eq(players.id, id));
  return row;
}

export async function touchPlayer(id: string): Promise<void> {
  await db.update(players).set({ lastSeenAt: new Date() }).where(eq(players.id, id));
}

export async function getLeaderboard(limit = 20): Promise<PlayerStats[]> {
  const rows = await db
    .select()
    .from(players)
    .where(sql`${players.gamesPlayed} > 0`)
    .orderBy(desc(players.wins), desc(players.shipsSunk))
    .limit(limit);
  return rows.map(toPlayerStats);
}

export function toPlayerStats(p: Player): PlayerStats {
  return {
    id: p.id,
    displayName: p.displayName,
    gamesPlayed: p.gamesPlayed,
    wins: p.wins,
    losses: p.losses,
    shotsFired: p.shotsFired,
    shotsHit: p.shotsHit,
    shipsSunk: p.shipsSunk,
    shipsLost: p.shipsLost,
    accuracy: p.shotsFired > 0 ? Math.round((p.shotsHit / p.shotsFired) * 100) : 0,
    winRate: p.gamesPlayed > 0 ? Math.round((p.wins / p.gamesPlayed) * 100) : 0,
  };
}

export interface CreateGameInput {
  hostId: string;
  boardSize: number;
  shipConfig: ShipConfigEntry[];
  allowAdjacent: boolean;
  salvoMode: boolean;
  extraTurnOnHit: boolean;
  turnTimerSec: number | null;
  isPublic: boolean;
}

export async function createGameSession(input: CreateGameInput): Promise<GameSessionRow> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateCode();
    try {
      const [row] = await db
        .insert(gameSessions)
        .values({
          id: nanoid(12),
          code,
          hostId: input.hostId,
          status: "waiting",
          isPublic: input.isPublic,
          boardSize: input.boardSize,
          shipConfig: input.shipConfig,
          allowAdjacent: input.allowAdjacent,
          salvoMode: input.salvoMode,
          extraTurnOnHit: input.extraTurnOnHit,
          turnTimerSec: input.turnTimerSec,
        })
        .returning();
      return row;
    } catch (err: any) {
      if (isUniqueViolation(err)) continue;
      throw err;
    }
  }
  throw new Error("Не удалось сгенерировать код игры, попробуйте ещё раз.");
}

export async function getGameByCode(code: string): Promise<GameSessionRow | undefined> {
  const [row] = await db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.code, code.toUpperCase()));
  return row;
}

export async function joinGameSession(code: string, guestId: string): Promise<GameSessionRow | undefined> {
  const [row] = await db
    .update(gameSessions)
    .set({ guestId, status: "placement", updatedAt: new Date() })
    .where(eq(gameSessions.code, code.toUpperCase()))
    .returning();
  return row;
}

export async function setGameStatus(
  code: string,
  status: string,
  extra: Partial<GameSessionRow> = {},
): Promise<void> {
  await db
    .update(gameSessions)
    .set({ status, updatedAt: new Date(), ...extra })
    .where(eq(gameSessions.code, code.toUpperCase()));
}

export async function listPublicOpenGames(): Promise<(GameSessionRow & { hostName: string })[]> {
  const rows = await db
    .select({ session: gameSessions, hostName: players.displayName })
    .from(gameSessions)
    .innerJoin(players, eq(gameSessions.hostId, players.id))
    .where(
      sql`${gameSessions.isPublic} = true and ${gameSessions.status} = 'waiting'`,
    )
    .orderBy(desc(gameSessions.createdAt))
    .limit(30);
  return rows.map((r) => ({ ...r.session, hostName: r.hostName }));
}

/** Applies the end-of-game stat deltas for both players atomically-ish. */
export async function recordGameResult(params: {
  winnerId: string;
  loserId: string;
  winnerShotsFired: number;
  winnerShotsHit: number;
  winnerShipsLost: number;
  loserShotsFired: number;
  loserShotsHit: number;
  loserShipsLost: number;
}): Promise<void> {
  await db
    .update(players)
    .set({
      gamesPlayed: sql`${players.gamesPlayed} + 1`,
      wins: sql`${players.wins} + 1`,
      shotsFired: sql`${players.shotsFired} + ${params.winnerShotsFired}`,
      shotsHit: sql`${players.shotsHit} + ${params.winnerShotsHit}`,
      shipsSunk: sql`${players.shipsSunk} + ${params.loserShipsLost}`,
      shipsLost: sql`${players.shipsLost} + ${params.winnerShipsLost}`,
      lastSeenAt: new Date(),
    })
    .where(eq(players.id, params.winnerId));

  await db
    .update(players)
    .set({
      gamesPlayed: sql`${players.gamesPlayed} + 1`,
      losses: sql`${players.losses} + 1`,
      shotsFired: sql`${players.shotsFired} + ${params.loserShotsFired}`,
      shotsHit: sql`${players.shotsHit} + ${params.loserShotsHit}`,
      shipsSunk: sql`${players.shipsSunk} + ${params.winnerShipsLost}`,
      shipsLost: sql`${players.shipsLost} + ${params.loserShipsLost}`,
      lastSeenAt: new Date(),
    })
    .where(eq(players.id, params.loserId));
}
