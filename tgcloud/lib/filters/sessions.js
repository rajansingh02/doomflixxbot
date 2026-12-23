import { db } from "sdk";
import { eq } from "sdk/db";
import {
  filterGroups,
  filterSettings,
  filterSetupSessions,
  messageFilters,
} from "../../schema.js";

export async function beginFilterSetup(userId) {
  await db
    .insert(filterSetupSessions)
    .values({ userId })
    .onConflictDoUpdate({
      target: filterSetupSessions.userId,
      set: { userId },
    })
    .run();
}

export async function getFilterSetup(userId) {
  return await db
    .select()
    .from(filterSetupSessions)
    .where(eq(filterSetupSessions.userId, userId))
    .get();
}

export async function finishFilterSetup(userId) {
  await db
    .delete(filterSetupSessions)
    .where(eq(filterSetupSessions.userId, userId))
    .run();
}

export async function setDatabaseChannel(databaseChannelId) {
  await db
    .insert(filterSettings)
    .values({ id: 1, databaseChannelId })
    .onConflictDoUpdate({
      target: filterSettings.id,
      set: { databaseChannelId },
    })
    .run();
}

export async function getDatabaseChannel() {
  return await db
    .select()
    .from(filterSettings)
    .where(eq(filterSettings.id, 1))
    .get();
}

export async function setFilterGroupEnabled(chatId, enabled) {
  await db
    .insert(filterGroups)
    .values({ chatId, enabled })
    .onConflictDoUpdate({
      target: filterGroups.chatId,
      set: { enabled },
    })
    .run();
}

export async function isFilterGroupEnabled(chatId) {
  const group = await db
    .select()
    .from(filterGroups)
    .where(eq(filterGroups.chatId, chatId))
    .get();

  return group?.enabled === true;
}

export async function saveMessageFilter(filter) {
  await db
    .insert(messageFilters)
    .values(filter)
    .onConflictDoUpdate({
      target: messageFilters.keyword,
      set: {
        responseFileId: filter.responseFileId,
        mediaType: filter.mediaType,
        url: filter.url,
        createdBy: filter.createdBy,
      },
    })
    .run();
}

export async function getMessageFilters() {
  return await db.select().from(messageFilters).all();
}
