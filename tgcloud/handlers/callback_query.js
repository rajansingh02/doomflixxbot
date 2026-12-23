import "../lib/autocaption/index.js";
import { routeCallbackQuery } from "../lib/core/router.js";

export default async function (callbackQuery, ctx) {
  await routeCallbackQuery(callbackQuery, ctx);
}