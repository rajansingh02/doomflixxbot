
import "../lib/autocaption/index.js";
import "../lib/cover/index.js";
import "../lib/filters/index.js";
import { routeMessage } from "../lib/core/router.js";

export default async function (message, ctx) {
  await routeMessage(message, ctx);
}
