
import { getModules } from "./registry.js";

const STOP_COMMAND = /^\/stop(?:@\w+)?$/i;

export async function routeMessage(message, ctx) {
  const text = message.text?.trim();

  if (text && STOP_COMMAND.test(text)) {
    for (const feature of getModules()) {
      if (typeof feature.handleStop === "function") {
        await feature.handleStop(message, ctx);
      }
    }

    return;
  }

  for (const feature of getModules()) {
    await feature.handle(message, ctx);
  }
}

export async function routeCallbackQuery(callbackQuery, ctx) {
  for (const feature of getModules()) {
    if (typeof feature.handleCallback === "function") {
      await feature.handleCallback(callbackQuery, ctx);
    }
  }
}
