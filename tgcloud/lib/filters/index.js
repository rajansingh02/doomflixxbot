import { api, tasks } from "sdk";
import { registerModule } from "../core/registry.js";
import {
  beginFilterSetup,
  finishFilterSetup,
  getDatabaseChannel,
  getFilterSetup,
  getMessageFilters,
  isFilterGroupEnabled,
  saveMessageFilter,
  setDatabaseChannel,
  setFilterGroupEnabled,
} from "./sessions.js";

const SET_FILTER_COMMAND = /^\/setfilter(?:@\w+)?$/i;
const SET_DATABASE_CHANNEL_COMMAND =
  /^\/setdbchannel(?:@\w+)?(?:\s+(.+))?$/i;
const ENABLE_FILTERS_COMMAND = /^\/enablex(?:@\w+)?$/i;
const DISABLE_FILTERS_COMMAND = /^\/disablex(?:@\w+)?$/i;
const FILTER_REPLY_CAPTION =
  "If you are not part of private channel kindly ask admin for link";

function getImage(message) {
  const photo = message.photo?.at(-1);
  if (photo?.file_id) {
    return { fileId: photo.file_id, mediaType: "photo" };
  }

  const document = message.document;
  if (document?.mime_type?.startsWith("image/") && document.file_id) {
    return { fileId: document.file_id, mediaType: "document" };
  }

  return null;
}

function normalizeFilterUrl(value) {
  let link = value.trim().replace(/^link-/i, "");

  if (/^@[\w]{5,32}$/.test(link)) {
    link = `https://t.me/${link.slice(1)}`;
  } else if (/^(?:www\.)?(?:t\.me|telegram\.me)\//i.test(link)) {
    link = `https://${link.replace(/^www\./i, "")}`;
  }

  if (/^https?:\/\/[^/\s?#]+(?:[/?#][^\s]*)?$/i.test(link)) return link;
  if (/^tg:\/\/user\?id=\d+$/i.test(link)) return link;

  return null;
}

function normalizeFilterKeyword(value) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function parseFilterCaption(caption, entities = []) {
  const match = caption?.match(
    /\[\s*filter-([^;\]]+?)\s*;\s*([^\]]+?)\s*\]/i
  );
  if (!match) return null;

  const keyword = normalizeFilterKeyword(match[1]);
  if (!keyword) return null;

  let url = normalizeFilterUrl(match[2]);
  if (!url && caption) {
    const tagStart = caption.indexOf(match[0]);
    const linkStart = caption.indexOf(match[2], tagStart);
    const linkEnd = linkStart + match[2].length;
    const linkedEntity = entities.find((entity) =>
      entity.type === "text_link" &&
      entity.offset < linkEnd &&
      entity.offset + entity.length > linkStart
    );
    if (linkedEntity) url = normalizeFilterUrl(linkedEntity.url);
  }

  if (!url) return null;
  return { keyword, url };
}

async function reply(message, text) {
  await api.sendMessage({
    chat_id: message.chat.id,
    text,
    reply_to_message_id: message.message_id,
  });
}

async function configureDatabaseChannel(message, channelIdText) {
  if (message.chat.type !== "private") {
    await reply(message, "Set the database channel by messaging me privately.");
    return;
  }

  if (!channelIdText) {
    await reply(message, "Usage: /setdbchannel -1001234567890");
    return;
  }

  const channelId = Number(channelIdText);
  if (!/^-100\d+$/.test(channelIdText) || !Number.isSafeInteger(channelId)) {
    await reply(message, "Please provide the channel's numeric ID (usually starts with -100).");
    return;
  }

  const requester = await api.getChatMember({
    chat_id: channelId,
    user_id: message.from.id,
  });
  if (requester.status !== "creator" && requester.status !== "administrator") {
    await reply(message, "Only a database-channel administrator can configure it.");
    return;
  }

  const bot = await api.getMe();
  const member = await api.getChatMember({
    chat_id: channelId,
    user_id: bot.id,
  });

  if (
    member.status !== "creator" &&
    (member.status !== "administrator" || member.can_post_messages !== true)
  ) {
    await reply(
      message,
      "I need to be an administrator with permission to post in that channel."
    );
    return;
  }

  await setDatabaseChannel(channelId);
  await reply(message, "Database channel saved.");
}

async function setGroupFilters(message, enabled) {
  if (message.chat.type !== "group" && message.chat.type !== "supergroup") {
    await reply(message, "Use this command in the group you want to configure.");
    return;
  }

  const member = await api.getChatMember({
    chat_id: message.chat.id,
    user_id: message.from.id,
  });
  if (member.status !== "creator" && member.status !== "administrator") {
    await reply(message, "Only group administrators can change filter settings.");
    return;
  }

  if (enabled) {
    const bot = await api.getMe();
    const botMember = await api.getChatMember({
      chat_id: message.chat.id,
      user_id: bot.id,
    });
    const canDeleteMessages =
      botMember.status === "creator" ||
      (botMember.status === "administrator" &&
        (message.chat.type === "group" ||
          botMember.can_delete_messages === true));
    if (!canDeleteMessages) {
      await reply(
        message,
        "Make me a group administrator with permission to delete messages before enabling filters."
      );
      return;
    }
  }

  await setFilterGroupEnabled(message.chat.id, enabled);
  await reply(
    message,
    enabled ? "Filters enabled in this group." : "Filters disabled in this group."
  );
}

async function saveIncomingFilter(message, userId) {
  const setup = await getFilterSetup(userId);
  if (!setup) return false;

  const image = getImage(message);
  if (!image) {
    await reply(
      message,
      "Please send a photo with caption [filter-name;https://example.com]."
    );
    return true;
  }

  const parsed = parseFilterCaption(
    message.caption,
    message.caption_entities
  );
  if (!parsed) {
    await reply(
      message,
      "Include [filter-name;https://t.me/channel] in the caption. Filter names may contain spaces."
    );
    return true;
  }

  const settings = await getDatabaseChannel();
  if (!settings) {
    await reply(message, "No database channel is set. Use /setdbchannel -1001234567890 first.");
    return true;
  }

  await api.copyMessage({
    chat_id: settings.databaseChannelId,
    from_chat_id: message.chat.id,
    message_id: message.message_id,
  });

  await saveMessageFilter({
    ...parsed,
    responseFileId: image.fileId,
    mediaType: image.mediaType,
    createdBy: userId,
  });
  await finishFilterSetup(userId);
  await reply(message, `Filter "${parsed.keyword}" saved. Existing filters with the same keyword were replaced.`);
  return true;
}

async function replyToMatchingFilter(message) {
  if (
    message.chat.type !== "group" &&
    message.chat.type !== "supergroup"
  ) {
    return;
  }

  if (!(await isFilterGroupEnabled(message.chat.id))) return;

  const text = normalizeFilterKeyword(message.text || message.caption || "");
  if (!text) return;

  const matches = (await getMessageFilters())
    .map((filter) => ({
      ...filter,
      matchKeyword: normalizeFilterKeyword(filter.keyword)
        .replace(/^filter-/, ""),
    }))
    .filter((filter) =>
      filter.matchKeyword && text.includes(filter.matchKeyword)
    )
    .sort((left, right) => right.matchKeyword.length - left.matchKeyword.length);
  const filter = matches[0];
  if (!filter) return;

  const replyMarkup = {
    inline_keyboard: [[{ text: "Open link", url: filter.url }]],
  };
  const params = {
    chat_id: message.chat.id,
    reply_to_message_id: message.message_id,
    reply_markup: replyMarkup,
  };

  let sentMessage;
  if (filter.mediaType === "photo") {
    sentMessage = await api.sendPhoto({
      ...params,
      photo: filter.responseFileId,
      caption: FILTER_REPLY_CAPTION,
    });
  } else {
    sentMessage = await api.sendDocument({
      ...params,
      document: filter.responseFileId,
      caption: FILTER_REPLY_CAPTION,
    });
  }

  await tasks.enqueue(
    "deleteFilterMessages",
    {
      chatId: message.chat.id,
      messageIds: [message.message_id, sentMessage.message_id],
    },
    { delay: 10 }
  );
}

async function handle(message) {
  const userId = message.from?.id;
  const text = message.text?.trim();
  if (!userId) return;

  const databaseChannelCommand = text?.match(SET_DATABASE_CHANNEL_COMMAND);
  if (databaseChannelCommand) {
    await configureDatabaseChannel(message, databaseChannelCommand[1]);
    return;
  }

  if (text && SET_FILTER_COMMAND.test(text)) {
    if (message.chat.type !== "private") {
      await reply(message, "Start filter setup by messaging me privately.");
      return;
    }

    const settings = await getDatabaseChannel();
    if (!settings) {
      await reply(message, "Set the database channel with /setdbchannel first.");
      return;
    }

    const member = await api.getChatMember({
      chat_id: settings.databaseChannelId,
      user_id: userId,
    });
    if (member.status !== "creator" && member.status !== "administrator") {
      await reply(message, "Only database-channel administrators can set filters.");
      return;
    }

    await beginFilterSetup(userId);
    await reply(
      message,
      "Send a photo with caption [filter-name;https://t.me/channel]. The filter name may contain spaces."
    );
    return;
  }

  if (text && ENABLE_FILTERS_COMMAND.test(text)) {
    await setGroupFilters(message, true);
    return;
  }

  if (text && DISABLE_FILTERS_COMMAND.test(text)) {
    await setGroupFilters(message, false);
    return;
  }

  if (message.chat.type === "private" && await saveIncomingFilter(message, userId)) {
    return;
  }

  await replyToMatchingFilter(message);
}

registerModule({
  name: "filters",
  handle,
});
