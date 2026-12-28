import {
  MutationCache,
  MutationObserver,
  QueryCache,
  QueryClient,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { Card, CardChanges, CardState, NewCard } from "../../shared/cards.ts";
import type { GoalChange, Progress } from "../../shared/goal.ts";
import { moveTags, withParents, type TagMoves } from "../../shared/tags.ts";
import type { Review } from "../../shared/review.ts";
import {
  archiveCard,
  createCard,
  createDraft,
  deleteCard,
  deleteDraft,
  editCard,
  loadCards,
  loadDrafts,
  reviewCard,
  unarchiveCard,
} from "./cards.ts";
import { ApiError, isSignedOut } from "./client.ts";
import { changeGoal, loadProgress } from "./goal.ts";
import { checkSession } from "./session.ts";
import { addTag, deleteTag, loadTags, renameTag } from "./tags.ts";

export const sessionKey = ["session"];
const cardsKey = ["cards"];
/** Inside cardsKey, so that drafts reload and follow their tags along with the other cards. */
const draftsKey = [...cardsKey, "draft"];
const tagsKey = ["tags"];
const progressKey = ["progress"];
const goalKey = ["goal"];

export function createQueryClient(): QueryClient {
  // Any refused request shows the sign-in screen.
  const onError = (error: Error) => {
    if (isSignedOut(error)) queryClient.setQueryData(sessionKey, false);
  };
  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        // Fail while offline instead of waiting silently.
        networkMode: "always",
        retry: (failures, error) => !(error instanceof ApiError) && failures < 2,
      },
      mutations: { networkMode: "always" },
    },
  });
  return queryClient;
}

export const useSession = () => useQuery({ queryKey: sessionKey, queryFn: checkSession });

/** Every active and archived card when no state is given. */
export const useCards = (state?: CardState) =>
  useQuery({ queryKey: [...cardsKey, state ?? "all"], queryFn: () => loadCards(state) });

export const useDraftCards = (enabled = true) =>
  useQuery({ queryKey: draftsKey, queryFn: loadDrafts, enabled });

/** Reads the loaded drafts at the moment of the call, for requests that run between renders. */
export function useReadDrafts() {
  const queryClient = useQueryClient();
  return () => queryClient.getQueryData<Card[]>(draftsKey) ?? [];
}

/** The order the API returns active and archived cards in. */
const oldestFirst = (a: Card, b: Card) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1);

/** Puts a changed card into every loaded list it belongs in. Without a card, removes it. */
function updateLoadedCards(queryClient: QueryClient, id: string, card?: Card) {
  for (const [key, cards] of queryClient.getQueriesData<Card[]>({ queryKey: cardsKey })) {
    if (!cards) continue;
    if (key[1] === "draft") {
      const known = cards.some((other) => other.id === id);
      const drafts = known
        ? cards.flatMap((other) => (other.id !== id ? other : (card ?? [])))
        : card
          ? [card, ...cards]
          : cards;
      queryClient.setQueryData(key, drafts.filter(({ state }) => state === "draft"));
      continue;
    }
    const others = cards.filter((other) => other.id !== id);
    const belongs =
      card && (key[1] === "all" ? card.state !== "draft" : key[1] === card.state);
    queryClient.setQueryData(key, belongs ? [...others, card].sort(oldestFirst) : others);
  }
}

function useCardMutation<Input, Output>(
  mutationFn: (input: Input) => Promise<Output>,
  /** The changed card, or only its id when it is gone. */
  toChange: (output: Output, input: Input) => { id: string; card?: Card },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    // Not returned, so a change counts as done before the cards have reloaded.
    onSuccess: (output, input) => {
      const { id, card } = toChange(output, input);
      updateLoadedCards(queryClient, id, card);
      void queryClient.invalidateQueries({ queryKey: cardsKey });
    },
    onError: (error) => {
      if (isTagGone(error)) void queryClient.invalidateQueries({ queryKey: tagsKey });
    },
  });
}

const changed = (card: Card) => ({ id: card.id, card });

export const useCreateCard = () => useCardMutation(createCard, changed);

export const useCreateDraft = () =>
  useCardMutation(
    ({ id, card }: { id: string; card: NewCard }) => createDraft(id, card),
    changed,
  );

export const useEditCard = () =>
  useCardMutation(
    ({ id, changes }: { id: string; changes: CardChanges }) => editCard(id, changes),
    changed,
  );

export const useArchiveCard = () => useCardMutation(archiveCard, changed);

export const useUnarchiveCard = () => useCardMutation(unarchiveCard, changed);

/** A card that is already gone counts as deleted, such as when an earlier answer was lost. */
const orGone = (deletion: Promise<void>) =>
  deletion.catch((error: unknown) => {
    if (!isCardGone(error)) throw error;
  });

export const useDeleteCard = () =>
  useCardMutation((id: string) => orGone(deleteCard(id)), (_, id) => ({ id }));

export function useDeleteDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => orGone(deleteDraft(id)),
    // Leaves the other cards alone, because it may have been approved on another device.
    onSuccess: (_, id) => {
      queryClient.setQueryData<Card[]>(draftsKey, (drafts) =>
        drafts?.filter((draft) => draft.id !== id),
      );
      void queryClient.invalidateQueries({ queryKey: cardsKey });
    },
  });
}

/** For after a failed change, which may have been saved even though the answer was lost. */
export function useReloadCards() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: cardsKey });
}

/** Every tag, in the order of the tree. */
export const useTags = () => useQuery({ queryKey: tagsKey, queryFn: loadTags });

export function useAddTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ parent, name }: { parent: string; name: string }) => addTag(parent, name),
    onSuccess: (tag) => {
      queryClient.setQueryData<string[]>(tagsKey, (tags) => tags && withParents([...tags, tag]));
      void queryClient.invalidateQueries({ queryKey: tagsKey });
    },
    // The tag it goes into may be gone.
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: tagsKey });
    },
  });
}

/** A new name for a tag, or its deletion when there is none. */
export interface TagChange {
  tag: string;
  name?: string;
}

/** What to do after a tag was renamed or deleted. `before` holds the tags from before that. */
export type OnTagMoved = (moves: TagMoves, change: TagChange, before: string[]) => void;

/** Renames or deletes a tag. `onMoved` is called even if the user has left the screen by then. */
export function useChangeTag(onMoved: OnTagMoved) {
  const queryClient = useQueryClient();
  const reload = () => {
    void queryClient.invalidateQueries({ queryKey: tagsKey });
    void queryClient.invalidateQueries({ queryKey: cardsKey });
  };
  return useMutation({
    mutationFn: ({ tag, name }: TagChange) =>
      name === undefined ? deleteTag(tag) : renameTag(tag, name),
    // Read before the change, because a refresh can bring in the new tags ahead of the answer.
    onMutate: () => queryClient.getQueryData<string[]>(tagsKey) ?? [],
    onSuccess: (moves, change, before) => {
      queryClient.setQueryData<string[]>(
        tagsKey,
        (tags) => tags && withParents(moveTags(tags, moves)),
      );
      queryClient.setQueriesData<Card[]>({ queryKey: cardsKey }, (cards) =>
        cards?.map((card) => ({ ...card, tags: moveTags(card.tags, moves) })),
      );
      onMoved(moves, change, before);
      reload();
    },
    // The change may have been saved even though the answer was lost.
    onError: reload,
  });
}

/** Whether a card was refused because its tag was renamed or deleted since. */
export const isTagGone = (error: unknown) => error instanceof ApiError && error.status === 409;

export const isCardGone = (error: unknown) => error instanceof ApiError && error.status === 404;

/** Puts a saved change into a day's loaded progress. */
async function updateProgress(queryClient: QueryClient, day: string, changes: Partial<Progress>) {
  const queryKey = [...progressKey, day];
  // A load that started before the save could bring back the old numbers, so it starts over. One
  // that failed gets another try.
  const reload =
    queryClient.isFetching({ queryKey }) > 0 || !queryClient.getQueryData<Progress>(queryKey);
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<Progress>(queryKey, (progress) => progress && { ...progress, ...changes });
  if (reload) void queryClient.invalidateQueries({ queryKey });
}

/** A day's saved progress, with a goal still being saved already in place. */
export function useSavedProgress(day: string) {
  const { data, ...query } = useQuery({
    queryKey: [...progressKey, day],
    queryFn: () => loadProgress(day),
  });
  const goal = useMutationState({
    filters: { mutationKey: goalKey, status: "pending" },
    select: (mutation) => (mutation.state.variables as GoalChange).goal,
  }).at(-1);
  return { ...query, data: data && goal !== undefined ? { ...data, goal } : data };
}

export function useChangeGoal() {
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationKey: goalKey,
    // One at a time, in order, so quick taps end on the last goal.
    scope: { id: "goal" },
    mutationFn: changeGoal,
    onSuccess: (_, { goal, day }) => updateProgress(queryClient, day, { goal }),
    // The goal may have been saved even though the answer was lost.
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: progressKey });
    },
  });
  // Read from the cache, so a failure still shows after leaving Settings and returning.
  const status = useMutationState({
    filters: { mutationKey: goalKey },
    select: (mutation) => mutation.state.status,
  }).at(-1);
  return { changeGoal: mutate, failed: status === "error" };
}

/** Saves ratings for a review session, which outlives any one screen and so can't use a hook. */
export function reviewSender(queryClient: QueryClient) {
  const observer = new MutationObserver(queryClient, {
    mutationFn: ({ id, review }: { id: string; review: Review }) => reviewCard(id, review),
    retry: (failures, error) =>
      !(error instanceof ApiError && error.status < 500) && failures < 2,
  });
  return async (id: string, review: Review): Promise<number | undefined> => {
    try {
      const { card: saved, reviewCount } = await observer.mutate({ id, review });
      // Loading every card again after each rating would be wasteful.
      queryClient.setQueriesData<Card[]>({ queryKey: cardsKey }, (cards) =>
        cards?.map((card) => (card.id === id ? saved : card)),
      );
      await updateProgress(queryClient, review.day, { reviewCount });
      // A rating saved after its day ended can change the streak that later days start from.
      void queryClient.invalidateQueries({
        queryKey: progressKey,
        predicate: ({ queryKey: [, day] }) => (day as string) > review.day,
      });
      return reviewCount;
    } catch (error) {
      if (!isCardGone(error)) throw error;
      // The card was archived or deleted elsewhere, so its rating is dropped.
      void queryClient.invalidateQueries({ queryKey: progressKey });
      void queryClient.invalidateQueries({ queryKey: cardsKey });
      return undefined;
    }
  };
}
