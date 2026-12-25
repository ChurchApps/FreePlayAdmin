// Browser codes for a language whose locale file has another name.
const ALIASES: Record<string, string> = { nb: "no", nn: "no", fil: "tl", in: "id" };

/** The first of the browser's languages (in the user's order) that has a locale file, and the full tag it came from; else English. */
export const pickLanguage = (tags: readonly string[], supported: string[]) => {
  for (const tag of tags) {
    const code = tag.toLowerCase().split(/[-_]/)[0];
    const language = ALIASES[code] || code;
    if (supported.includes(language)) return { language, tag };
  }
  return { language: "en", tag: "en-US" };
};
