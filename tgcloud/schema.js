import { table, integer, text, index, sql } from "sdk/db";

export const autocaptionSessions = table("autocaption_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  chatId: integer("chat_id").notNull(),
  userId: integer("user_id").notNull(),
  template: text("template").notNull(),
  currentSeason: integer("current_season").notNull(),
  startingEpisode: integer("starting_episode").notNull(),
  progressMessageId: integer("progress_message_id"),
  status: text("status").notNull().default("collecting"),
  deliveryStartedAt: integer("delivery_started_at"),
  deliveryToken: text("delivery_token"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .default(sql`(unixepoch())`),
});

export const autocaptionFiles = table("autocaption_files", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: integer("session_id").notNull(),
  sourceChatId: integer("source_chat_id").notNull(),
  sourceMessageId: integer("source_message_id").notNull(),
  fileName: text("file_name").notNull(),
  fileId: text("file_id"),
  mediaType: text("media_type"),
  coverFileId: text("cover_file_id"),
  season: integer("season").notNull(),
  episode: integer("episode").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .default(sql`(unixepoch())`),
}, (t) => ({
  sessionEpisodeIdx: index("idx_autocaption_session_episode")
    .on(t.sessionId, t.season, t.episode),
}));

export const coverSessions = table("cover_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  chatId: integer("chat_id").notNull(),
  userId: integer("user_id").notNull(),
  coverFileId: text("cover_file_id").notNull(),
  status: text("status").notNull().default("active"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .default(sql`(unixepoch())`),
});