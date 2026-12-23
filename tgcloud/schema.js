import { table, integer, text, boolean, index, sql } from "sdk/db";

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

export const messageFilters = table("message_filters", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  keyword: text("keyword").notNull().unique(),
  responseFileId: text("response_file_id").notNull(),
  mediaType: text("media_type").notNull(),
  url: text("url").notNull(),
  createdBy: integer("created_by").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .default(sql`(unixepoch())`),
});

export const filterGroups = table("filter_groups", {
  chatId: integer("chat_id").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
});

export const filterSettings = table("filter_settings", {
  id: integer("id").primaryKey(),
  databaseChannelId: integer("database_channel_id").notNull(),
});

export const filterSetupSessions = table("filter_setup_sessions", {
  userId: integer("user_id").primaryKey(),
});