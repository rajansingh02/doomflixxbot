import { db } from "sdk";
import { and, desc, eq } from "sdk/db";
import { coverSessions } from "../../schema.js";

export async function saveCover(chatId, userId, coverFileId) {
  await db
    .update(coverSessions)
    .set({ status: "replaced" })
    .where(
      and(
        eq(coverSessions.chatId, chatId),
        eq(coverSessions.userId, userId),
        eq(coverSessions.status, "active")
      )
    )
    .run();

  await db
    .insert(coverSessions)
    .values({
      chatId,
      userId,
      coverFileId,
      status: "active",
    })
    .run();
}

export async function getActiveCover(chatId, userId) {
  return await db
    .select()
    .from(coverSessions)
    .where(
      and(
        eq(coverSessions.chatId, chatId),
        eq(coverSessions.userId, userId),
        eq(coverSessions.status, "active")
      )
    )
    .orderBy(desc(coverSessions.id))
    .limit(1)
    .get();
}

export async function consumeCover(coverId) {
  await db
    .update(coverSessions)
    .set({ status: "applied" })
    .where(
      and(
        eq(coverSessions.id, coverId),
        eq(coverSessions.status, "active")
      )
    )
    .run();
}
