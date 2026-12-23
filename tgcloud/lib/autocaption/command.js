
import { extractEpisodeInfo } from "./parser.js";

export function isScaptionDoneCommand(text) {
  return /^\/scaptiond(?:@\w+)?$/i.test(text?.trim() || "");
}

export function parseScaptionCommand(text) {
  if (typeof text !== "string") return null;

  const match = text.match(/^\/scaption(?:@\w+)?\s+(.+)$/i);

  if (!match) return null;

  const template = match[1].trim();
  const episodeInfo = extractEpisodeInfo(template);

  if (!episodeInfo) {
    return {
      error: "Invalid template. Example: /scaption S01E01.Series.Name.mkv",
    };
  }

  return {
    template,
    season: episodeInfo.season,
    startingEpisode: episodeInfo.episode,
  };
}
