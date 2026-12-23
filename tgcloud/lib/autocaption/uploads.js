
import { db } from "sdk";
import { and, eq } from "sdk/db";
import { autocaptionFiles } from "../../schema.js";
import {
  consumeCover,
  getActiveCover,
} from "../cover/sessions.js";
import { extractEpisodeInfo } from "./parser.js";

function getMediaInfo(message) {
  for (const [mediaType, media] of [
    ["document", message.document],
    ["video", message.video],
    ["audio", message.audio],
    ["animation", message.animation],
  ]) {
    if (media?.file_name) {
      return {
        fileName: media.file_name,
        fileId: media.file_id || null,
        mediaType,
      };
    }
  }

  return null;
}

export async function recordUpload(message, session) {
  const media = getMediaInfo(message);

  if (!media) {
    return { status: "unsupported" };
  }

  const { fileName, fileId, mediaType } = media;
  const episode = extractEpisodeInfo(
    fileName,
    session.currentSeason
  );

  if (!episode) {
    return {
      status: "unmatched",
      fileName,
    };
  }

  const existing = await db
    .select()
    .from(autocaptionFiles)
    .where(
      and(
        eq(autocaptionFiles.sessionId, session.id),
        eq(autocaptionFiles.sourceChatId, message.chat.id),
        eq(autocaptionFiles.sourceMessageId, message.message_id)
      )
    )
    .get();

  if (existing) {
    return { status: "duplicate" };
  }

  const isCoverableVideo = mediaType === "video" ||
    (mediaType === "document" &&
      message.document?.mime_type === "video/mp4");
  const cover = isCoverableVideo
    ? await getActiveCover(message.chat.id, message.from.id)
    : null;

  await db
    .insert(autocaptionFiles)
    .values({
      sessionId: session.id,
      sourceChatId: message.chat.id,
      sourceMessageId: message.message_id,
      fileName,
      fileId,
      mediaType: cover && mediaType === "document" ? "video" : mediaType,
      coverFileId: cover?.coverFileId || null,
      season: episode.season,
      episode: episode.episode,
      status: "pending",
    })
    .run();

  if (cover) {
    await consumeCover(cover.id);
  }

  if (episode.season !== session.currentSeason) {
    return {
      status: "season_mismatch",
      fileName,
      season: episode.season,
      episode: episode.episode,
    };
  }

  return {
    status: "saved",
    fileName,
    season: episode.season,
    episode: episode.episode,
  };
}
