import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router";
import { useCards } from "../api/queries.ts";
import { isFiltering, isSameFilter, matchesFilter, noFilter, type CardFilter } from "../filters.ts";
import { FlipCard } from "../review/FlipCard.tsx";
import { GoalCard } from "../review/GoalCard.tsx";
import { ReviewBar } from "../review/ReviewBar.tsx";
import { useReviewSession } from "../review/ReviewProvider.tsx";
import type { ReviewList } from "../review/session.ts";
import { useProgress } from "../review/useProgress.ts";
import { CardsProblem } from "../ui/CardsProblem.tsx";
import { FilterSheet } from "../ui/FilterSheet.tsx";
import { Message } from "../ui/Message.tsx";
import { Segments, type Choice } from "../ui/Segments.tsx";
import type { EditDraft } from "./EditCardScreen.tsx";

/** What to keep while a card is edited during review. Used above the screens. */
export function useReviewEdit() {
  const [draft, setDraft] = useState<EditDraft>(null);
  /** The turn whose card was on its back when Edit opened, to show that side again. */
  const [flippedTurn, setFlippedTurn] = useState<number | null>(null);
  return { draft, setDraft, flippedTurn, setFlippedTurn };
}

type ReviewEdit = ReturnType<typeof useReviewEdit>;

export function Review({ edit }: { edit: ReviewEdit }) {
  return (
    <>
      <h1 className="sr-only">Review</h1>
      <ReviewStream edit={edit} />
    </>
  );
}

function ReviewStream({ edit }: { edit: ReviewEdit }) {
  const { flippedTurn, setFlippedTurn, setDraft } = edit;
  const navigate = useNavigate();
  const session = useReviewSession();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const { list, missed, currentId, turn, filter, saveFailed, celebration } = state;
  /** The sheet's choices while it is open. They apply when it closes. */
  const [choices, setChoices] = useState<CardFilter | null>(null);
  const { progress } = useProgress();
  const query = useCards("active");
  const { data: cards, dataUpdatedAt } = query;

  // Runs before painting, so a missing card is replaced unseen. dataUpdatedAt also covers a
  // refresh that changed nothing, since a new day may have started.
  useLayoutEffect(() => {
    if (cards) session.setCards(cards);
  }, [session, cards, dataUpdatedAt]);

  // Being here again means that an edit was saved or given up. The card has its side by now.
  useLayoutEffect(() => {
    setDraft(null);
    setFlippedTurn(null);
  }, [setDraft, setFlippedTurn]);

  // Cards come back at 4 AM even if the app is left open on "No cards left today".
  useEffect(() => {
    if (!cards || currentId !== null) return;
    const timer = setInterval(() => session.setCards(cards), 60_000);
    return () => clearInterval(timer);
  }, [session, cards, currentId]);

  if (!cards) return <CardsProblem query={query} />;

  const card = cards.find(({ id }) => id === currentId);

  const closeSheet = (chosen: CardFilter, restart: boolean) => {
    setChoices(null);
    if (restart || !isSameFilter(chosen, filter)) session.applyFilter(chosen);
  };

  const lists: Choice<ReviewList>[] = [
    { value: "all", name: "All" },
    { value: "missed", name: "Missed", count: missed || undefined },
  ];

  return (
    <>
      <div className="mb-3 flex-none">
        <Segments
          label="Cards to review"
          group="list"
          choices={lists}
          value={list}
          onChange={(chosen) => session.showList(chosen)}
          releaseFocus
        />
      </div>
      {(cards.length > 0 || list === "missed") && (
        <ReviewBar
          list={list}
          progress={progress}
          filter={filter}
          left={state.left}
          run={state.run}
          onOpenFilter={() => setChoices(filter)}
          onChangeFilter={(next) => session.applyFilter(next)}
        />
      )}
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
        <FlipCard
          key={turn}
          card={card}
          startFlipped={turn === flippedTurn}
          onRate={(rating) => {
            // A swiped card rates a moment after it is let go, and may have been replaced by then.
            if (session.getState().turn === turn) session.rate(rating);
          }}
          onEdit={(flipped) => {
            setFlippedTurn(flipped ? turn : null);
            void navigate(`/edit/${encodeURIComponent(card.id)}`);
          }}
        />
      ) : list === "missed" ? (
        currentId === null && (
          <Message
            key="missed"
            text="No missed cards"
            detail="Cards you forget show up here until you get them right."
            action={{ label: "Review all cards", onClick: () => session.showList("all") }}
          />
        )
      ) : cards.length === 0 ? (
        <Message text="No cards yet" />
      ) : (
        currentId === null &&
        (isFiltering(filter) ? (
          // The keys keep a held Enter from pressing the other message's button.
          <Message
            key="filtered"
            text={state.finished ? "All cards reviewed" : "No cards match"}
            action={{ label: "Clear filter", onClick: () => session.applyFilter(noFilter) }}
          />
        ) : (
          <Message
            key="endless"
            text="No cards left today"
            action={{ label: "Go again", onClick: () => session.goAgain() }}
          />
        ))
      )}
      {choices && (
        <FilterSheet
          filter={choices}
          onChange={setChoices}
          onClose={() => closeSheet(choices, false)}
          // Once every card is rated, Show goes through them again.
          onShow={() => closeSheet(choices, currentId === null)}
          count={cards.filter((card) => matchesFilter(card, choices)).length}
        />
      )}
    </>
  );
}
