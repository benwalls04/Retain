import type { Card, CardChanges, CardState, NewCard } from "../../shared/cards.ts";
import { api } from "./client.ts";

/** Oldest first. Loads active and archived cards when no state is given. */
export const loadCards = (state?: CardState) =>
  api<Card[]>("GET", state ? `/cards?state=${state}` : "/cards");

export const createCard = (card: NewCard) => api<Card>("POST", "/cards", card);

export const editCard = (id: string, changes: CardChanges) =>
  api<Card>("PATCH", `/cards/${encodeURIComponent(id)}`, changes);

export const archiveCard = (id: string) => editCard(id, { state: "archived" });

export const unarchiveCard = (id: string) => editCard(id, { state: "active" });

export const deleteCard = (id: string) => api("DELETE", `/cards/${encodeURIComponent(id)}`);
