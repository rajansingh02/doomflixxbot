
import { db } from "sdk";
import { and, eq, desc } from "sdk/db";
import { autocaptionSessions } from "../../schema.js";

export async function getActiveSession(chatId, userId) {
  return await db
    .select()
    .from(autocaptionSessions)
    .where(
      and(
        eq(autocaptionSessions.chatId, chatId),
        eq(autocaptionSessions.userId, userId),
        eq(autocaptionSessions.status, "collecting")
      )
    )
    .orderBy(desc(autocaptionSessions.id))
    .limit(1)
    .get();
}

export async function getLatestSession(chatId, userId) {
  return await db
    .select()
    .from(autocaptionSessions)
    .where(
      and(
        eq(autocaptionSessions.chatId, chatId),
        eq(autocaptionSessions.userId, userId)
      )
    )
    .orderBy(desc(autocaptionSessions.id))
    .limit(1)
    .get();
}

export async function createSession({
  chatId,
  userId,
  template,
  season,
  startingEpisode,
}) {
  // Close any previous collecting session for this user in this chat.
  await db
    .update(autocaptionSessions)
    .set({ status: "closed" })
    .where(
      and(
        eq(autocaptionSessions.chatId, chatId),
        eq(autocaptionSessions.userId, userId),
        eq(autocaptionSessions.status, "collecting")
      )
    )
    .run();

  const result = await db
    .insert(autocaptionSessions)
    .values({
      chatId,
      userId,
      template,
      currentSeason: season,
      startingEpisode,
      status: "collecting",
    })
    .returning()
    .run();

  return result[0];
}

export async function updateSessionSeason(sessionId, season) {
  await db
    .update(autocaptionSessions)
    .set({ currentSeason: season })
    .where(eq(autocaptionSessions.id, sessionId))
    .run();
}

export async function setProgressMessageId(sessionId, messageId) {
  await db
    .update(autocaptionSessions)
    .set({ progressMessageId: messageId })
    .where(eq(autocaptionSessions.id, sessionId))
    .run();
}

export async function getSessionById(sessionId) {
  return await db
    .select()
    .from(autocaptionSessions)
    .where(eq(autocaptionSessions.id, sessionId))
    .get();
}

export async function startNextSeason(
  sessionId,
  expectedCurrentSeason,
  nextSeason
) {
  const result = await db
    .update(autocaptionSessions)
    .set({
      currentSeason: nextSeason,
      status: "collecting",
      deliveryStartedAt: null,
      deliveryToken: null,
    })
    .where(
      and(
        eq(autocaptionSessions.id, sessionId),
        eq(autocaptionSessions.status, "finished"),
        eq(autocaptionSessions.currentSeason, expectedCurrentSeason)
      )
    )
    .returning()
    .run();

  return result.length > 0;
}

export async function acquireDeliveryLock(sessionId) {
  const now = Math.floor(Date.now() / 1000);
  const staleBefore = now - 300;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  // Acquire a collecting session.
  const acquired = await db
    .update(autocaptionSessions)
    .set({
      status: "delivering",
      deliveryStartedAt: now,
      deliveryToken: token,
    })
    .where(
      and(
        eq(autocaptionSessions.id, sessionId),
        eq(autocaptionSessions.status, "collecting")
      )
    )
    .returning()
    .run();

  if (acquired.length > 0) return token;

  // Check whether the existing delivery lease has expired.
  const session = await getSessionById(sessionId);

  if (
    !session ||
    session.status !== "delivering" ||
    !session.deliveryStartedAt ||
    !session.deliveryToken ||
    session.deliveryStartedAt > staleBefore
  ) {
    return null;
  }

  // Compare both old values to prevent concurrent recovery.
  const recovered = await db
    .update(autocaptionSessions)
    .set({
      status: "delivering",
      deliveryStartedAt: now,
      deliveryToken: token,
    })
    .where(
      and(
        eq(autocaptionSessions.id, sessionId),
        eq(autocaptionSessions.status, "delivering"),
        eq(
          autocaptionSessions.deliveryStartedAt,
          session.deliveryStartedAt
        ),
        eq(
          autocaptionSessions.deliveryToken,
          session.deliveryToken
        )
      )
    )
    .returning()
    .run();

  return recovered.length > 0 ? token : null;
}

export async function renewDeliveryLock(sessionId, token) {
  const result = await db
    .update(autocaptionSessions)
    .set({ deliveryStartedAt: Math.floor(Date.now() / 1000) })
    .where(
      and(
        eq(autocaptionSessions.id, sessionId),
        eq(autocaptionSessions.status, "delivering"),
        eq(autocaptionSessions.deliveryToken, token)
      )
    )
    .returning()
    .run();

  return result.length > 0;
}

export async function releaseDeliveryLock(sessionId, token) {
  await db
    .update(autocaptionSessions)
    .set({
      status: "collecting",
      deliveryStartedAt: null,
      deliveryToken: null,
    })
    .where(
      and(
        eq(autocaptionSessions.id, sessionId),
        eq(autocaptionSessions.status, "delivering"),
        eq(autocaptionSessions.deliveryToken, token)
      )
    )
    .run();
}

export async function completeDeliveryLock(sessionId, token) {
  const result = await db
    .update(autocaptionSessions)
    .set({
      status: "finished",
      deliveryStartedAt: null,
      deliveryToken: null,
    })
    .where(
      and(
        eq(autocaptionSessions.id, sessionId),
        eq(autocaptionSessions.status, "delivering"),
        eq(autocaptionSessions.deliveryToken, token)
      )
    )
    .returning()
    .run();

  return result.length > 0;
}


export async function advanceCollectingSeason(
  sessionId,
  expectedCurrentSeason,
  nextSeason
) {
  const result = await db
    .update(autocaptionSessions)
    .set({
      currentSeason: nextSeason,
    })
    .where(
      and(
        eq(autocaptionSessions.id, sessionId),
        eq(autocaptionSessions.status, "collecting"),
        eq(autocaptionSessions.currentSeason, expectedCurrentSeason)
      )
    )
    .returning()
    .run();

  return result.length > 0;
}

export async function stopSession(sessionId) {
  const result = await db
    .update(autocaptionSessions)
    .set({
      status: "stopped",
      deliveryStartedAt: null,
      deliveryToken: null,
    })
    .where(
      and(
        eq(autocaptionSessions.id, sessionId),
        eq(autocaptionSessions.status, "collecting")
      )
    )
    .returning()
    .run();

  if (result.length > 0) return true;

  const deliveryResult = await db
    .update(autocaptionSessions)
    .set({
      status: "stopped",
      deliveryStartedAt: null,
      deliveryToken: null,
    })
    .where(
      and(
        eq(autocaptionSessions.id, sessionId),
        eq(autocaptionSessions.status, "delivering")
      )
    )
    .returning()
    .run();

  return deliveryResult.length > 0;
}
