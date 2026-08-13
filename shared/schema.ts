import { pgTable, text, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ---------------------------------------------------------------------------
// Players — identified only by a display name (no auth). Stats persist across
// games as long as the display name stays "theirs" (see server/nameRegistry.ts
// for the collision-resolution rules).
// ---------------------------------------------------------------------------
export const players = pgTable("players", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull().unique(),
  baseName: text("base_name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
  gamesPlayed: integer("games_played").notNull().default(0),
  wins: integer("wins").notNull().default(0),
  losses: integer("losses").notNull().default(0),
  shotsFired: integer("shots_fired").notNull().default(0),
  shotsHit: integer("shots_hit").notNull().default(0),
  shipsSunk: integer("ships_sunk").notNull().default(0),
  shipsLost: integer("ships_lost").notNull().default(0),
});

export type Player = typeof players.$inferSelect;
export type InsertPlayer = typeof players.$inferInsert;

// A single ship "class" in the fleet configuration, e.g. { size: 4, count: 1 }
export interface ShipConfigEntry {
  size: number;
  count: number;
}

export const GAME_STATUS = ["waiting", "placement", "battle", "finished", "abandoned"] as const;
export type GameStatus = (typeof GAME_STATUS)[number];

// ---------------------------------------------------------------------------
// Game sessions — one row per match. Live board/shot state lives in server
// memory (server/gameManager.ts) while it's being played; this row is the
// durable record of settings + final outcome.
// ---------------------------------------------------------------------------
export const gameSessions = pgTable("game_sessions", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  hostId: text("host_id")
    .notNull()
    .references(() => players.id),
  guestId: text("guest_id").references(() => players.id),
  status: text("status").notNull().default("waiting"),
  isPublic: boolean("is_public").notNull().default(true),
  boardSize: integer("board_size").notNull().default(10),
  shipConfig: jsonb("ship_config").$type<ShipConfigEntry[]>().notNull(),
  allowAdjacent: boolean("allow_adjacent").notNull().default(true),
  salvoMode: boolean("salvo_mode").notNull().default(false),
  extraTurnOnHit: boolean("extra_turn_on_hit").notNull().default(true),
  turnTimerSec: integer("turn_timer_sec"),
  winnerId: text("winner_id").references(() => players.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  finishedAt: timestamp("finished_at"),
});

export type GameSessionRow = typeof gameSessions.$inferSelect;
export type InsertGameSessionRow = typeof gameSessions.$inferInsert;

export const playersRelations = relations(players, ({ many }) => ({
  hostedGames: many(gameSessions, { relationName: "host" }),
}));

export const gameSessionsRelations = relations(gameSessions, ({ one }) => ({
  host: one(players, { fields: [gameSessions.hostId], references: [players.id], relationName: "host" }),
  guest: one(players, { fields: [gameSessions.guestId], references: [players.id], relationName: "guest" }),
  winner: one(players, { fields: [gameSessions.winnerId], references: [players.id], relationName: "winner" }),
}));
