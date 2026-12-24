import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { useCards } from "../api/queries.ts";
import { FlipCard } from "../review/FlipCard.tsx";
import { useReviewSession } from "../review/ReviewProvider.tsx";
import { Message } from "../ui/Message.tsx";

export function Review() {
  return (
    <>
      <h1 className="sr-only">Review</h1>
      <ReviewStream />
    </>
  );
}

function ReviewStream() {
  const session = useReviewSession();
  const { currentId, turn, saveFailed } = useSyncExternalStore(session.subscribe, session.getState);
  const { data: cards, dataUpdatedAt, ...query } = useCards("active");

  // Runs before painting, so a missing card is replaced unseen. dataUpdatedAt also covers a
  // refresh that changed nothing, since a new day may have started.
  useLayoutEffect(() => {
    if (cards) session.setCards(cards);
  }, [session, cards, dataUpdatedAt]);

  // Cards come back at 4 AM even if the app is left open on "No cards left today".
  useEffect(() => {
    if (!cards || currentId !== null) return;
    const timer = setInterval(() => session.setCards(cards), 60_000);
    return () => clearInterval(timer);
  }, [session, cards, currentId]);

  if (!cards) {
    // Counts rather than isError, which is false again while a retry runs.
    if (query.failureCount === 0 && query.errorUpdateCount === 0) return null;
    return (
      <Message
        text="Can’t load your cards"
        action={{
          label: "Try again",
          onClick: () => void query.refetch(),
          disabled: query.isFetching,
        }}
      />
    );
  }

  const card = cards.find(({ id }) => id === currentId);
  return (
    <>
      {saveFailed && (
        <div role="alert" className="mb-2 flex flex-none items-center justify-between text-xs">
          Some ratings aren’t saved
          <button
            type="button"
            className="h-11 cursor-pointer font-semibold text-accent"
            onClick={() => void session.sendWaiting()}
          >
            Try again
          </button>
        </div>
      )}
      {card ? (
        <FlipCard key={turn} card={card} onRate={(rating) => session.rate(rating)} />
      ) : cards.length === 0 ? (
        <Message text="No cards yet" />
      ) : (
        currentId === null && (
          <Message
            text="No cards left today"
            action={{ label: "Go again", onClick: () => session.goAgain() }}
          />
        )
      )}
    </>
  );
}
