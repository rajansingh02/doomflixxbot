import { db } from "sdk";
import { and, eq, asc } from "sdk/db";
import { autocaptionFiles } from "../../schema.js";

export async function getPendingFiles(sessionId, season) {
  const files = await db
    .select()
    .from(autocaptionFiles)
    .where(
      and(
        eq(autocaptionFiles.sessionId, sessionId),
        eq(autocaptionFiles.season, season),
        eq(autocaptionFiles.status, "pending")
      )
    )
    .orderBy(
      asc(autocaptionFiles.episode),
      asc(autocaptionFiles.id)
    )
    .all();

  return files;
}

export async function markFileDelivered(fileId) {
  await db
    .update(autocaptionFiles)
    .set({ status: "delivered" })
    .where(eq(autocaptionFiles.id, fileId))
    .run();
}

export async function getFilesForSeason(sessionId, season) {
  return await db
    .select()
    .from(autocaptionFiles)
    .where(
      and(
        eq(autocaptionFiles.sessionId, sessionId),
        eq(autocaptionFiles.season, season)
      )
    )
    .orderBy(
      asc(autocaptionFiles.episode),
      asc(autocaptionFiles.id)
    )
    .all();
}