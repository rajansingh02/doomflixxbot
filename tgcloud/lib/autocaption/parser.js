export function extractEpisodeInfo(filename, defaultSeason = null) {
  const name = filename.toLowerCase();

  // S01E02, S01 E02, S01.E02, S01-E02
  let match = name.match(/s(\d{1,2})[\s._-]*e(\d{1,3})/i);

  if (match) {
    return {
      season: Number(match[1]),
      episode: Number(match[2]),
    };
  }

  // 1x02
  match = name.match(/(\d{1,2})x(\d{1,3})/i);

  if (match) {
    return {
      season: Number(match[1]),
      episode: Number(match[2]),
    };
  }

  // E02, EP02, EP 02, Episode 02
  match = name.match(/(?:episode|ep|e)\s*(\d{1,3})/i);

  if (match && defaultSeason !== null) {
    return {
      season: defaultSeason,
      episode: Number(match[1]),
    };
  }

  return null;
}

export function buildCaption(template, season, episode) {
  // S01E02-style template
  const seasonPattern = /(S\s*)(\d+)([\s._-]*E\s*)(\d+)/i;

  if (seasonPattern.test(template)) {
    return template.replace(
      seasonPattern,
      (_, beforeSeason, oldSeason, middle, oldEpisode) => {
        const newSeason = String(season).padStart(oldSeason.length, "0");
        const newEpisode = String(episode).padStart(oldEpisode.length, "0");

        return `${beforeSeason}${newSeason}${middle}${newEpisode}`;
      }
    );
  }

  // 1x02-style template
  const xPattern = /(\d+)(\s*x\s*)(\d+)/i;

  return template.replace(
    xPattern,
    (_, oldSeason, middle, oldEpisode) => {
      const newSeason = String(season).padStart(oldSeason.length, "0");
      const newEpisode = String(episode).padStart(oldEpisode.length, "0");

      return `${newSeason}${middle}${newEpisode}`;
    }
  );
}