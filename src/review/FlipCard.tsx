import { useState } from "react";
import type { Card } from "../../shared/cards.ts";
import type { Rating } from "../../shared/review.ts";
import { Icon } from "../ui/Icon.tsx";
import { useReviewKeys } from "./useReviewKeys.ts";

/** Longer text is smaller and left-aligned, for reading instead of glancing. */
const LONG_TEXT = 240;

const FACE = "absolute inset-0 overflow-hidden rounded-card bg-card backface-hidden";

interface FlipCardProps {
  card: Card;
  /** Starts back side up. Later changes to this do nothing. */
  startFlipped: boolean;
  onRate: (rating: Rating) => void;
  /** Called with whether the back is showing. */
  onEdit: (flipped: boolean) => void;
}

/** Give it a new key for every turn. */
export function FlipCard({ card, startFlipped, onRate, onEdit }: FlipCardProps) {
  const [flipped, setFlipped] = useState(startFlipped);
  const flip = () => setFlipped(!flipped);
  useReviewKeys(flip, (rating) => {
    if (flipped) onRate(rating);
  });

  return (
    <div className="relative mb-[30px] min-h-0 flex-1 perspective-[1400px]">
      <div
        className={`absolute inset-0 transition-transform duration-350 transform-3d motion-reduce:transition-none ${flipped ? "rotate-y-180" : ""}`}
      >
        <div className={FACE} inert={flipped}>
          <Side
            text={card.front}
            onFlip={flip}
            className="inset-0"
            shortClassName="inset-y-14 px-8 text-3xl font-medium"
          />
        </div>
        <div className={`${FACE} rotate-y-180`} inert={!flipped}>
          {/* The space above a short answer equals the ratings' height, which centers it on the card. */}
          <Side
            text={card.back}
            onFlip={flip}
            className="inset-x-0 top-0 bottom-[92px]"
            shortClassName="top-[92px] bottom-0 px-8 text-xl"
          />
          <div className="absolute inset-x-0 bottom-0 flex h-[92px] text-lg font-semibold">
            <button type="button" className="flex-1 cursor-pointer" onClick={() => onRate("forgot")}>
              Forgot
            </button>
            <button
              type="button"
              className="flex-1 cursor-pointer text-accent"
              onClick={() => onRate("got-it")}
            >
              Got it
            </button>
          </div>
        </div>
      </div>
      {/* Outside the part that rotates, so it stays still. */}
      <button
        type="button"
        aria-label="Edit card"
        className="absolute top-3 right-3 grid size-11 cursor-pointer place-items-center text-muted"
        onClick={() => onEdit(flipped)}
      >
        <Icon name="edit" />
      </button>
    </div>
  );
}

interface SideProps {
  text: string;
  onFlip: () => void;
  className: string;
  shortClassName: string;
}

/** One side's text, which flips the card when pressed and scrolls below the edit icon when it doesn't fit. */
function Side({ text, onFlip, className, shortClassName }: SideProps) {
  const style =
    text.length > LONG_TEXT
      ? "top-[60px] bottom-0 px-7 pb-7 text-left text-[19px] leading-[1.5] text-pretty mask-b-from-[calc(100%-44px)]"
      : `text-center text-balance ${shortClassName}`;
  return (
    <button
      type="button"
      className={`absolute cursor-pointer rounded-card -outline-offset-2 ${className}`}
      onClick={onFlip}
    >
      <span
        className={`absolute inset-x-0 flex flex-col justify-center-safe overflow-y-auto wrap-break-word whitespace-pre-wrap ${style}`}
      >
        {text}
      </span>
    </button>
  );
}
