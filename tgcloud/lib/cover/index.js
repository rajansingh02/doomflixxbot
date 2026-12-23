import { api } from "sdk";
import { registerModule } from "../core/registry.js";
import { getActiveSession } from "../autocaption/sessions.js";
import {
  consumeCover,
  getActiveCover,
  saveCover,
} from "./sessions.js";
import { getFilterSetup } from "../filters/sessions.js";

function getCoverFileId(message) {
  const photo = message.photo?.at(-1);
  if (photo?.file_id) return photo.file_id;

  if (
    message.document?.mime_type === "image/jpeg" &&
    message.document.file_id
  ) {
    return message.document.file_id;
  }

  return null;
}

async function handle(message) {
  const userId = message.from?.id;
  if (!userId) return;

  if (message.chat.type === "private" && await getFilterSetup(userId)) {
    return;
  }

  const coverFileId = getCoverFileId(message);

  if (coverFileId) {
    await saveCover(message.chat.id, userId, coverFileId);
    await api.sendMessage({
      chat_id: message.chat.id,
      text: "Cover saved. Send a video next to apply it.",
      reply_to_message_id: message.message_id,
    });
    return;
  }

  if (message.document?.mime_type?.startsWith("image/")) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: "Please send the cover as a photo or JPEG file.",
      reply_to_message_id: message.message_id,
    });
    return;
  }

  const video = message.video ||
    (message.document?.mime_type === "video/mp4" ? message.document : null);
  if (!video?.file_id) return;

  const session = await getActiveSession(message.chat.id, userId);
  if (session) return;

  const cover = await getActiveCover(message.chat.id, userId);
  if (!cover) return;

  await api.sendVideo({
    chat_id: message.chat.id,
    video: video.file_id,
    cover: cover.coverFileId,
    ...(message.caption ? { caption: message.caption } : {}),
    ...(message.caption_entities
      ? { caption_entities: message.caption_entities }
      : {}),
    reply_to_message_id: message.message_id,
  });

  await consumeCover(cover.id);
}

registerModule({
  name: "cover",
  handle,
});
