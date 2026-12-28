import type { Card, CardChanges, CardState, NewCard } from "../../shared/cards.ts";
import type { Review, SavedReview } from "../../shared/review.ts";
import { api } from "./client.ts";

/** Oldest first. Loads active and archived cards when no state is given. */
export const loadCards = (state?: CardState) =>
  api<Card[]>("GET", state ? `/cards?state=${state}` : "/cards");

/** The ones saved last come first. */
export const loadDrafts = () => api<Card[]>("GET", "/cards?state=draft");

export const createCard = (card: NewCard) => api<Card>("POST", "/cards", card);

/** Saves a new draft under the id given. Sending it again updates that draft. */
export const createDraft = (id: string, card: NewCard) =>
  api<Card>("PUT", `/cards/${encodeURIComponent(id)}`, card);

export const editCard = (id: string, changes: CardChanges) =>
  api<Card>("PATCH", `/cards/${encodeURIComponent(id)}`, changes);

export const archiveCard = (id: string) => editCard(id, { state: "archived" });

export const unarchiveCard = (id: string) => editCard(id, { state: "active" });

export const deleteCard = (id: string) => api("DELETE", `/cards/${encodeURIComponent(id)}`);

/** Refused with 404 when the card is no longer a draft. */
export const deleteDraft = (id: string) =>
  api("DELETE", `/cards/${encodeURIComponent(id)}?state=draft`);

/** Saves a rating. Sending the same review again changes nothing. */
export const reviewCard = (id: string, review: Review) =>
  api<SavedReview>("POST", `/cards/${encodeURIComponent(id)}/reviews`, review);
