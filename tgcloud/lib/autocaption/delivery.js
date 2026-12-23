
import { api } from "sdk";
import {
  getPendingFiles,
  getFilesForSeason,
  markFileDelivered,
} from "./batch.js";
import { buildCaption } from "./parser.js";
import {
  acquireDeliveryLock,
  renewDeliveryLock,
  releaseDeliveryLock,
  completeDeliveryLock,
} from "./sessions.js";

function mediaGroupKind(file) {
  if (!file.fileId) return null;
  if (file.mediaType === "document" || file.mediaType === "audio") {
    return file.mediaType;
  }
  if (file.mediaType === "photo" || file.mediaType === "video") {
    return "visual";
  }
  return null;
}

function mediaGroupItem(file, caption) {
  return {
    type: file.mediaType,
    media: file.fileId,
    caption,
  };
}

async function deleteSeasonSources(sessionId, season) {
  const files = await getFilesForSeason(sessionId, season);
  let failed = 0;

  for (const file of files) {
    try {
      await api.deleteMessage({
        chat_id: file.sourceChatId,
        message_id: file.sourceMessageId,
      });
    } catch (error) {
      failed++;

      console.error("Source deletion failed:", {
        fileName: file.fileName,
        error: error.message,
      });
    }
  }

  return { failed };
}

export async function deliverBatch(session) {
  const token = await acquireDeliveryLock(session.id);

  if (!token) {
    return {
      delivered: 0,
      total: 0,
      complete: false,
      busy: true,
    };
  }

  let delivered = 0;
  let files = [];

  try {
    files = await getPendingFiles(
      session.id,
      session.currentSeason
    );

    // Recover completion if all files were sent before the prior handler stopped.
    if (files.length === 0) {
      const seasonFiles = await getFilesForSeason(
        session.id,
        session.currentSeason
      );

      const cleanup = await deleteSeasonSources(
        session.id,
        session.currentSeason
      );

      if (seasonFiles.length === 0) {
        await releaseDeliveryLock(session.id, token);

        return {
          delivered: 0,
          total: 0,
          complete: false,
          empty: true,
        };
      }

      const completed = await completeDeliveryLock(session.id, token);

      if (!completed) {
        return {
          delivered: 0,
          total: seasonFiles.length,
          complete: false,
          error: "Delivery lock was lost. Send /scaptiond to retry remaining files.",
        };
      }

      return {
        delivered: seasonFiles.length,
        total: seasonFiles.length,
        complete: true,
        sourceDeleteFailed: cleanup.failed,
      };
    }

    // Albums are limited to 10 compatible media items; older uploads fall back to copyMessage.
    for (let index = 0; index < files.length;) {
      const kind = mediaGroupKind(files[index]);
      let end = index + 1;

      while (
        kind &&
        end < files.length &&
        end - index < 10 &&
        mediaGroupKind(files[end]) === kind
      ) {
        end++;
      }

      const batch = files.slice(index, end);

      if (batch.length > 1) {
        await api.sendMediaGroup({
          chat_id: session.chatId,
          media: batch.map((file) =>
            mediaGroupItem(
              file,
              buildCaption(session.template, file.season, file.episode)
            )
          ),
        });
      } else {
        const file = batch[0];
        const caption = buildCaption(
          session.template,
          file.season,
          file.episode
        );

        await api.copyMessage({
          chat_id: session.chatId,
          from_chat_id: file.sourceChatId,
          message_id: file.sourceMessageId,
          caption,
        });
      }

      delivered += batch.length;

      const [, renewed] = await Promise.all([
        Promise.all(batch.map((file) => markFileDelivered(file.id))),
        renewDeliveryLock(session.id, token),
      ]);

      if (!renewed) {
        return {
          delivered,
          total: files.length,
          complete: false,
          error: "Delivery lock was lost. Send /scaptiond to retry remaining files.",
        };
      }

      index = end;
    }

    // All copies succeeded. Now delete the original uploads.
    const cleanup = await deleteSeasonSources(
      session.id,
      session.currentSeason
    );

    const completed = await completeDeliveryLock(session.id, token);

    if (!completed) {
      return {
        delivered,
        total: files.length,
        complete: false,
        error: "Delivery lock was lost. Send /scaptiond to retry remaining files.",
      };
    }

    return {
      delivered,
      total: files.length,
      complete: true,
      sourceDeleteFailed: cleanup.failed,
    };
  } catch (error) {
    console.error("Auto Caption delivery failed:", {
      sessionId: session.id,
      error: error.message,
    });

    await releaseDeliveryLock(session.id, token);

    return {
      delivered,
      total: files.length,
      complete: false,
      error: error.description || error.message,
    };
  }
}
