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

/** A tag as shown to the user, such as "cs > databases". */
export const showPath = (tag: string): string => tag.replaceAll("/", " > ");

/**
 * The path of a tag made of these names, each nested inside the one before, or "" when they are
 * all empty. `parent` is the tag to put it in, or "" for the top level.
 */
export function newTag(parent: string, names: string[], known: string[]): string {
  const path = toPath(names.join("/"));
  if (path === "") return "";
  return matchSpelling(parent === "" ? path : `${parent}/${path}`, withParents(known));
}

/**
 * The tags to save, including typed text that is exactly a known tag. Matches the spelling of
 * every tag again, because some may have been added before the known tags had loaded.
 */
export function finishTags(tags: string[], typed: string, known: string[]): string[] {
  const finished: string[] = [];
  for (const path of tags) {
    const tag = matchSpelling(path, withParents([...known, ...finished]));
    if (!finished.includes(tag)) finished.push(tag);
  }
  const inUse = withParents([...known, ...finished]);
  const typedTag = matchSpelling(toPath(typed), inUse);
  if (inUse.includes(typedTag) && !finished.includes(typedTag)) finished.push(typedTag);
  return finished;
}

/**
 * The known tags and their parents that contain the typed text, best matches first. Without
 * text, all of them. Leaves out the tags already on the card.
 */
export function matchingTags(typed: string, known: string[], tags: string[]): string[] {
  const path = toPath(typed).toLowerCase();
  // After a separator, only what is nested under the typed level matches.
  const query = path !== "" && /[>/]\s*$/.test(typed) ? `${path}/` : path;
  const rank = (tag: string) => {
    const text = tag.toLowerCase();
    if (text.startsWith(query)) return 0;
    if (text.includes(`/${query}`)) return 1;
    return text.includes(query) ? 2 : 3;
  };
  return withParents(known)
    .filter((tag) => !tags.includes(tag) && rank(tag) < 3)
    .sort((a, b) => rank(a) - rank(b));
}
