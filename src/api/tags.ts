import type { TagMoves } from "../../shared/tags.ts";
import { api } from "./client.ts";

/** Every tag, in the order of the tree. */
export const loadTags = () => api<string[]>("GET", "/tags");

/** Adds a tag and returns its path. Returns the existing one when the name is taken. */
export const addTag = async (parent: string, name: string): Promise<string> =>
  (await api<{ tag: string }>("POST", "/tags", { parent, name })).tag;

/** Refused with 409 when a tag beside it has the name. */
export const renameTag = async (tag: string, name: string): Promise<TagMoves> =>
  (await api<{ moves: TagMoves }>("PATCH", "/tags", { tag, name })).moves;

/** Moves everything in the tag up one level. */
export const deleteTag = async (tag: string): Promise<TagMoves> =>
  (await api<{ moves: TagMoves }>("DELETE", `/tags?tag=${encodeURIComponent(tag)}`)).moves;
