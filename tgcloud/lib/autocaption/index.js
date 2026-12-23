
import { api } from "sdk";
import { registerModule } from "../core/registry.js";
import {
  parseScaptionCommand,
  isScaptionDoneCommand,
} from "./command.js";
import {
  createSession,
  getActiveSession,
  getLatestSession,
  getSessionById,
  setProgressMessageId,
  startNextSeason,
  advanceCollectingSeason,
  stopSession,
} from "./sessions.js";
import { recordUpload } from "./uploads.js";
import { getPendingFiles } from "./batch.js";
import { deliverBatch } from "./delivery.js";

function collectionKeyboard(session) {
  return {
    inline_keyboard: [[
      {
        text: "Done",
        callback_data: `ac_done:${session.id}`,
      },
      {
        text: "Stop",
        callback_data: `ac_stop:${session.id}`,
      },
    ]],
  };
}

function mismatchKeyboard(session, nextSeason) {
  return {
    inline_keyboard: [
      [{
        text: `Advance to Season ${nextSeason}`,
        callback_data: `ac_advance:${session.id}:${session.currentSeason}:${nextSeason}`,
      }],
      [{
        text: "Stop",
        callback_data: `ac_stop:${session.id}`,
      }],
    ],
  };
}

async function updateProgress(session, text, replyMarkup = null) {
  if (!session.progressMessageId) return;

  await api.editMessageText({
    chat_id: session.chatId,
    message_id: session.progressMessageId,
    text,
    reply_markup: replyMarkup || { inline_keyboard: [] },
  });
}

async function showCollectionProgress(session, extraText = "") {
  const files = await getPendingFiles(
    session.id,
    session.currentSeason
  );

  const count = files.length;

  await updateProgress(
    session,
    `Received ${count} ${count === 1 ? "file" : "files"} for Season ${session.currentSeason}.${extraText}\n\nUpload more files or press Done.`,
    collectionKeyboard(session)
  );
}

async function deliverSession(session) {
  if (
    session.status !== "collecting" &&
    session.status !== "delivering"
  ) {
    return;
  }

  const result = await deliverBatch(session);

  if (result.busy) {
    await updateProgress(
      session,
      "Delivery is already running. Please wait."
    );
    return;
  }

  if (result.empty) {
    await showCollectionProgress(
      session,
      "\n\nNo matching files are ready yet."
    );
    return;
  }

  if (result.total === 0) {
    await showCollectionProgress(
      session,
      "\n\nNo matching files are ready yet."
    );
    return;
  }

    if (result.complete) {
        const nextSeason = session.currentSeason + 1;

        const oldMessageId = session.progressMessageId;

        const completionMessage = await api.sendMessage({
            chat_id: session.chatId,
            text: `Season ${session.currentSeason} complete. Delivered ${result.delivered} files.\n\nReady for Season ${nextSeason}?`,
            reply_markup: {
                inline_keyboard: [[
                    {
                        text: `Start Season ${nextSeason}`,
                        callback_data: `ac_next:${session.id}:${nextSeason}`,
                    },
                ]],
            },
        });

        await setProgressMessageId(
            session.id,
            completionMessage.message_id
        );

        if (oldMessageId) {
            try {
                await api.deleteMessage({
                    chat_id: session.chatId,
                    message_id: oldMessageId,
                });
            } catch (error) {
                console.error("Could not delete old progress message:", error.message);
            }
        }

        return;
    }

  await updateProgress(
    session,
    `Delivered ${result.delivered} of ${result.total} files.\n\nDelivery stopped: ${result.error || "Unknown error"}.\n\nPress Done to retry the remaining files.`,
    collectionKeyboard(session)
  );
}

async function handleStop(message) {
  if (!message.from?.id) return;

  const session = await getLatestSession(
    message.chat.id,
    message.from.id
  );

  if (
    !session ||
    (session.status !== "collecting" &&
      session.status !== "delivering")
  ) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: "Nothing is currently running. The bot is idle.",
      reply_to_message_id: message.message_id,
    });
    return;
  }

  const stopped = await stopSession(session.id);

  if (!stopped) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: "This session has already stopped or finished.",
      reply_to_message_id: message.message_id,
    });
    return;
  }

  await updateProgress(
    session,
    "Auto Caption stopped. The bot is idle."
  );

  await api.sendMessage({
    chat_id: message.chat.id,
    text: "Stopped. The bot is idle and ready for a new command.",
    reply_to_message_id: message.message_id,
  });
}

async function handle(message) {
  const text = message.text?.trim();

  if (!message.from?.id) return;

  if (
    message.photo?.length ||
    message.document?.mime_type?.startsWith("image/")
  ) {
    return;
  }

  // Backup text command for delivery.
  if (text && isScaptionDoneCommand(text)) {
    const session = await getLatestSession(
      message.chat.id,
      message.from.id
    );

    if (!session) {
      await api.sendMessage({
        chat_id: message.chat.id,
        text: "No Auto Caption session found.",
        reply_to_message_id: message.message_id,
      });
      return;
    }

    await deliverSession(session);
    return;
  }

  // Start a new Auto Caption session.
  if (text) {
    const result = parseScaptionCommand(text);

    if (result) {
      if (result.error) {
        await api.sendMessage({
          chat_id: message.chat.id,
          text: result.error,
          reply_to_message_id: message.message_id,
        });
        return;
      }

      const session = await createSession({
        chatId: message.chat.id,
        userId: message.from.id,
        template: result.template,
        season: result.season,
        startingEpisode: result.startingEpisode,
      });

      const statusMessage = await api.sendMessage({
        chat_id: message.chat.id,
        text: `Auto Caption ready for Season ${session.currentSeason}.\n\nReceived 0 files. Upload your files or press Done when finished.`,
        reply_markup: collectionKeyboard(session),
        reply_to_message_id: message.message_id,
      });

      await setProgressMessageId(
        session.id,
        statusMessage.message_id
      );

      return;
    }
  }

  // Process uploads for the active session.
  const session = await getActiveSession(
    message.chat.id,
    message.from.id
  );

  if (!session) return;

  const result = await recordUpload(message, session);

  if (result.status === "season_mismatch") {
    await updateProgress(
      session,
      `Season mismatch detected!\n\nCurrent session: Season ${session.currentSeason}\nUploaded file: ${result.fileName}\nDetected season: ${result.season}\n\nThe file has been saved. Choose whether to advance or stop.`,
      mismatchKeyboard(session, result.season)
    );
    return;
  }

  if (result.status === "saved") {
    await showCollectionProgress(session);
    return;
  }

  if (result.status === "unmatched") {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: `Couldn't identify the season and episode in "${result.fileName}". Please check the filename.`,
      reply_to_message_id: message.message_id,
    });
    return;
  }

  if (result.status === "unsupported") {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: "I couldn't find a supported media file with a filename in that message.",
      reply_to_message_id: message.message_id,
    });
  }
}

async function handleCallback(callbackQuery) {
  const data = callbackQuery.data || "";
  const userId = callbackQuery.from?.id;

  // Stop button.
  let match = data.match(/^ac_stop:(\d+)$/);

  if (match) {
    const session = await getSessionById(Number(match[1]));

    if (!session || session.userId !== userId) {
      await api.answerCallbackQuery({
        callback_query_id: callbackQuery.id,
        text: "This button belongs to another user.",
        show_alert: true,
      });
      return;
    }

    const stopped = await stopSession(session.id);

    await api.answerCallbackQuery({
      callback_query_id: callbackQuery.id,
      text: stopped ? "Session stopped." : "Session is no longer active.",
    });

    if (stopped) {
      await updateProgress(
        session,
        "Auto Caption stopped. The bot is idle."
      );
    }

    return;
  }

  // Advance an active collection to the detected season.
  match = data.match(/^ac_advance:(\d+):(\d+):(\d+)$/);

  if (match) {
    const sessionId = Number(match[1]);
    const expectedSeason = Number(match[2]);
    const nextSeason = Number(match[3]);

    const session = await getSessionById(sessionId);

    if (!session || session.userId !== userId) {
      await api.answerCallbackQuery({
        callback_query_id: callbackQuery.id,
        text: "This button belongs to another user.",
        show_alert: true,
      });
      return;
    }

    if (
      nextSeason <= expectedSeason ||
      session.currentSeason !== expectedSeason ||
      session.status !== "collecting"
    ) {
      await api.answerCallbackQuery({
        callback_query_id: callbackQuery.id,
        text: "This season can no longer be selected.",
        show_alert: true,
      });
      return;
    }

    const advanced = await advanceCollectingSeason(
      sessionId,
      expectedSeason,
      nextSeason
    );

    if (!advanced) {
      await api.answerCallbackQuery({
        callback_query_id: callbackQuery.id,
        text: "Season could not be changed. Try again.",
        show_alert: true,
      });
      return;
    }

    const updatedSession = await getSessionById(sessionId);

    await api.answerCallbackQuery({
      callback_query_id: callbackQuery.id,
      text: `Advanced to Season ${nextSeason}.`,
    });

    await showCollectionProgress(
      updatedSession,
      "\n\nPreviously uploaded matching files have been retained."
    );

    return;
  }

  // Done button.
  match = data.match(/^ac_done:(\d+)$/);

  if (match) {
    const session = await getSessionById(Number(match[1]));

    if (!session || session.userId !== userId) {
      await api.answerCallbackQuery({
        callback_query_id: callbackQuery.id,
        text: "This button belongs to another user.",
        show_alert: true,
      });
      return;
    }

    if (
      session.status !== "collecting" &&
      session.status !== "delivering"
    ) {
      await api.answerCallbackQuery({
        callback_query_id: callbackQuery.id,
        text: "This session is no longer active.",
        show_alert: true,
      });
      return;
    }

    await api.answerCallbackQuery({
      callback_query_id: callbackQuery.id,
      text: "Starting delivery...",
    });

    await deliverSession(session);
    return;
  }

  // Start the next season after successful delivery.
  match = data.match(/^ac_next:(\d+):(\d+)$/);

  if (!match) return;

  const sessionId = Number(match[1]);
  const nextSeason = Number(match[2]);

  const session = await getSessionById(sessionId);

  if (!session || session.userId !== userId) {
    await api.answerCallbackQuery({
      callback_query_id: callbackQuery.id,
      text: "This button belongs to another user.",
      show_alert: true,
    });
    return;
  }

  if (
    session.status !== "finished" ||
    nextSeason !== session.currentSeason + 1
  ) {
    await api.answerCallbackQuery({
      callback_query_id: callbackQuery.id,
      text: "This season cannot be started from this button.",
      show_alert: true,
    });
    return;
  }

  const started = await startNextSeason(
    sessionId,
    session.currentSeason,
    nextSeason
  );

  if (!started) {
    await api.answerCallbackQuery({
      callback_query_id: callbackQuery.id,
      text: "This season has already been started.",
      show_alert: true,
    });
    return;
  }

  const updatedSession = await getSessionById(sessionId);

  await api.answerCallbackQuery({
    callback_query_id: callbackQuery.id,
    text: `Season ${nextSeason} started.`,
  });

  await updateProgress(
    updatedSession,
    `Season ${nextSeason} started.\n\nReceived 0 files. Upload your files or press Done when finished.`,
    collectionKeyboard(updatedSession)
  );
}

registerModule({
  name: "autocaption",
  handle,
  handleCallback,
  handleStop,
});
