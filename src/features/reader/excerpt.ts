const MAX_CHARS = 210;
const MAX_WORDS = 38;

/**
 * Shortens card and list copy to about four lines: at most 38 words or 210 characters,
 * cut between words. The stylesheet still clamps to four lines on narrow screens.
 */
export function excerpt(text: string): string {
  const words = text.trim().split(/\s+/);
  const kept = words.slice(0, MAX_WORDS).join(" ");
  const characters = [...kept];
  if (words.length <= MAX_WORDS && characters.length <= MAX_CHARS) return kept;
  let cut = characters.slice(0, MAX_CHARS).join("");
  // Drop a word the character limit split in two, unless it is the only word.
  if (characters.length > MAX_CHARS && characters[MAX_CHARS] !== " ") {
    const space = cut.lastIndexOf(" ");
    if (space > 0) cut = cut.slice(0, space);
  }
  return cut.replace(/[\s.,;:!?–—-]+$/u, "") + "…";
}
