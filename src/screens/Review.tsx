import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { useCards } from "../api/queries.ts";
import { FlipCard } from "../review/FlipCard.tsx";
import { GoalBar } from "../review/GoalBar.tsx";
import { GoalCard } from "../review/GoalCard.tsx";
import { useReviewSession } from "../review/ReviewProvider.tsx";
import { useProgress } from "../review/useProgress.ts";
import { CardsProblem } from "../ui/CardsProblem.tsx";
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
  const { currentId, turn, saveFailed, celebration } = useSyncExternalStore(
    session.subscribe,
    session.getState,
  );
  const { progress } = useProgress();
  const query = useCards("active");
  const { data: cards, dataUpdatedAt } = query;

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

  if (!cards) return <CardsProblem query={query} />;

  const card = cards.find(({ id }) => id === currentId);
  return (
    <>
      {progress && cards.length > 0 && <GoalBar progress={progress} />}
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
      {celebration !== null ? (
        <GoalCard streak={celebration} onContinue={() => session.endCelebration()} />
      ) : card ? (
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
