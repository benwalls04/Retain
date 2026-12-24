/** Turns typed text such as "cs > databases" or "cs/databases" into a path, ignoring empty levels. */
export function toPath(text: string): string {
  return text
    .split(/[>/]/)
    .map((level) => level.trim())
    .filter((level) => level !== "")
    .join("/");
}

/** Every tag in use, along with the levels above it, in alphabetical order. */
export function withParents(paths: string[]): string[] {
  const all = new Set<string>();
  for (const path of paths) {
    const levels = path.split("/");
    levels.forEach((_, index) => all.add(levels.slice(0, index + 1).join("/")));
  }
  return [...all].sort((a, b) => a.localeCompare(b));
}

/** Takes the spelling of tags in use for levels that differ from them only in capitals. */
function matchSpelling(path: string, inUse: string[]): string {
  let matched = "";
  for (const level of path.split("/")) {
    const next = matched === "" ? level : `${matched}/${level}`;
    matched = inUse.includes(next)
      ? next
      : (inUse.find((tag) => tag.toLowerCase() === next.toLowerCase()) ?? next);
  }
  return matched;
}

function addPaths(tags: string[], paths: string[], known: string[]): string[] {
  const added = [...tags];
  for (const path of paths) {
    const tag = matchSpelling(path, withParents([...known, ...added]));
    if (!added.includes(tag)) added.push(tag);
  }
  return added;
}

const toPaths = (text: string) =>
  text
    .split(",")
    .map(toPath)
    .filter((path) => path !== "");

/**
 * Adds typed text to a card's tags, one tag for each part between commas.
 * `known` holds the tags on every card.
 */
export const addTags = (tags: string[], text: string, known: string[]): string[] =>
  addPaths(tags, toPaths(text), known);

/**
 * The tags to save, including typed text that isn't a tag yet. Matches the spelling of every tag
 * again, because some may have been added before the known tags had loaded.
 */
export const finishTags = (tags: string[], typed: string, known: string[]): string[] =>
  addPaths([], [...tags, ...toPaths(typed)], known);

/** Up to six known tags or their parents that contain the typed text, best matches first. */
export function suggestTags(typed: string, known: string[], tags: string[]): string[] {
  const path = toPath(typed).toLowerCase();
  if (path === "") return [];
  // After a separator, only what is nested under the typed level matches.
  const query = /[>/]\s*$/.test(typed) ? `${path}/` : path;
  const rank = (tag: string) => {
    const text = tag.toLowerCase();
    if (text.startsWith(query)) return 0;
    if (text.includes(`/${query}`)) return 1;
    return text.includes(query) ? 2 : 3;
  };
  return withParents(known)
    .filter((tag) => !tags.includes(tag) && rank(tag) < 3)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 6);
}
