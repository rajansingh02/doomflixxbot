import { api } from "sdk";

export default async function ({ chatId, messageIds }) {
  const deletions = await Promise.allSettled(
    messageIds.map((messageId) =>
      api.deleteMessage({
        chat_id: chatId,
        message_id: messageId,
      })
    )
  );
  const failures = deletions.filter((result) => result.status === "rejected");

  if (failures.length > 0) {
    for (const failure of failures) {
      console.error("Could not delete a filter message:", failure.reason);
    }
    throw new Error(`Failed to delete ${failures.length} filter message(s).`);
  }
}
