import { useRef, useState, type PointerEvent } from "react";
import { useReviewKeys } from "./useReviewKeys.ts";

/** Moving this many pixels makes a press a drag, which no longer counts as a tap. */
const DRAG_START = 8;
/** Letting go at least this far away moves on. Closer, the card returns. */
const SWIPE_LENGTH = 60;
const LEAVE_MS = 180;

/** The celebration, shown in place of a card until it is swiped, tapped or passed with a key. */
export function GoalCard({ streak, onContinue }: { streak: number; onContinue: () => void }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [phase, setPhase] = useState<"still" | "dragging" | "leaving">("still");
  useReviewKeys(onContinue, onContinue);

  const distanceFrom = (event: PointerEvent) => ({
    x: event.clientX - start.current!.x,
    y: event.clientY - start.current!.y,
  });

  const onPointerDown = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || phase === "leaving") return;
    start.current = { x: event.clientX, y: event.clientY };
    dragged.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!start.current || !event.isPrimary) return;
    const moved = distanceFrom(event);
    if (!dragged.current && Math.hypot(moved.x, moved.y) < DRAG_START) return;
    dragged.current = true;
    setPhase("dragging");
    setOffset(moved);
  };

  const onPointerEnd = (event: PointerEvent) => {
    if (!start.current || !event.isPrimary) return;
    const moved = distanceFrom(event);
    start.current = null;
    if (!dragged.current) return;
    if (event.type === "pointerup" && Math.hypot(moved.x, moved.y) >= SWIPE_LENGTH) {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return onContinue();
      setPhase("leaving");
      setOffset({ x: moved.x * 2, y: moved.y * 2 });
      setTimeout(onContinue, LEAVE_MS);
    } else {
      setPhase("still");
      setOffset({ x: 0, y: 0 });
    }
  };

  return (
    // Reaches the edges of the column and hides the part of the card that is dragged past them.
    <div className="relative -mx-6 min-h-0 flex-1 overflow-clip">
      <button
        type="button"
        className={`absolute inset-x-6 top-0 bottom-[30px] flex cursor-pointer touch-none flex-col items-center justify-center gap-2 rounded-card bg-accent text-4xl font-semibold text-on-accent -outline-offset-8 select-none focus-visible:outline-on-accent ${phase === "dragging" ? "" : "transition-[translate,opacity] duration-180 motion-reduce:transition-none"} ${phase === "leaving" ? "opacity-0" : ""}`}
        style={{ translate: `${offset.x}px ${offset.y}px` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        // The browser also reports a click after a drag. A key press has no detail.
        onClick={(event) => {
          if (event.detail === 0 || !dragged.current) onContinue();
        }}
      >
        Goal reached
        <span className="text-lg font-normal">{streak} day streak</span>
        <span className="absolute bottom-[34px] text-[17px] font-normal">Swipe to continue</span>
      </button>
    </div>
  );
}
