import {
  MutationCache,
  MutationObserver,
  QueryCache,
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { Card, CardChanges, CardState } from "../../shared/cards.ts";
import type { Review } from "../../shared/review.ts";
import {
  archiveCard,
  createCard,
  deleteCard,
  editCard,
  loadCards,
  reviewCard,
  unarchiveCard,
} from "./cards.ts";
import { ApiError, isSignedOut } from "./client.ts";
import { checkSession } from "./session.ts";

export const sessionKey = ["session"];
const cardsKey = ["cards"];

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

function useCardMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    // Not returned, so a change counts as done before the cards have reloaded.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: cardsKey });
    },
  });
}

export const useCreateCard = () => useCardMutation(createCard);

export const useEditCard = () =>
  useCardMutation(({ id, changes }: { id: string; changes: CardChanges }) => editCard(id, changes));

export const useArchiveCard = () => useCardMutation(archiveCard);

export const useUnarchiveCard = () => useCardMutation(unarchiveCard);

export const useDeleteCard = () => useCardMutation(deleteCard);

/** Saves ratings for a review session, which outlives any one screen and so can't use a hook. */
export function reviewSender(queryClient: QueryClient) {
  const observer = new MutationObserver(queryClient, {
    mutationFn: ({ id, review }: { id: string; review: Review }) => reviewCard(id, review),
    retry: (failures, error) =>
      !(error instanceof ApiError && error.status < 500) && failures < 2,
  });
  return async (id: string, review: Review): Promise<void> => {
    try {
      const saved = await observer.mutate({ id, review });
      // Loading every card again after each rating would be wasteful.
      queryClient.setQueriesData<Card[]>({ queryKey: cardsKey }, (cards) =>
        cards?.map((card) => (card.id === id ? saved : card)),
      );
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw error;
      // The card was archived or deleted elsewhere, so its rating is dropped.
      void queryClient.invalidateQueries({ queryKey: cardsKey });
    }
  };
}
