import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { Rating } from "../../shared/review.ts";

/** Letting go at least this many pixels to the side rates the card. Closer, it returns. */
export const SWIPE_LENGTH = 90;
/** Moving this many pixels makes a press a drag, which no longer counts as a tap. */
const DRAG_START = 8;
/** Matches the duration of the card's transition. */
const LEAVE_MS = 180;

interface Press {
  pointerId: number;
  x: number;
  y: number;
  /** Undecided until the pointer has moved far enough. */
  drag: "undecided" | "swipe" | "other";
}

/**
 * Rates a card by dragging it sideways, right for Got it and left for Forgot. Spread `handlers`
 * on the element to swipe. While `canRate` is false, a drag only stops being a tap.
 */
export function useSwipe<T extends HTMLElement>(
  canRate: boolean,
  onRate: (rating: Rating) => void,
) {
  const ref = useRef<T>(null);
  const press = useRef<Press | null>(null);
  const dragged = useRef(false);
  const [offset, setOffset] = useState(0);
  const [phase, setPhase] = useState<"still" | "dragging" | "leaving">("still");

  // Keeps a swipe that turns downward from becoming a scroll. React's own touch listeners can't
  // prevent scrolling.
  useEffect(() => {
    const element = ref.current!;
    const onTouchMove = (event: TouchEvent) => {
      if (press.current?.drag === "swipe" && event.cancelable) event.preventDefault();
    };
    element.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => element.removeEventListener("touchmove", onTouchMove);
  }, []);

  const putBack = () => {
    setPhase("still");
    setOffset(0);
  };

  const onPointerDown = (event: ReactPointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || phase === "leaving") return;
    const { pointerId, clientX: x, clientY: y } = event;
    press.current = { pointerId, x, y, drag: "undecided" };
    dragged.current = false;
  };

  const cancel = (event: PointerEvent) => {
    if (press.current?.pointerId !== event.pointerId) return;
    press.current = null;
    putBack();
  };

  const onPointerMove = useEffectEvent((event: PointerEvent) => {
    const current = press.current;
    if (current?.pointerId !== event.pointerId) return;
    // The mouse button was let go somewhere that didn't report it.
    if (event.buttons === 0) return cancel(event);
    const x = event.clientX - current.x;
    const y = event.clientY - current.y;
    if (current.drag === "undecided") {
      if (Math.hypot(x, y) < DRAG_START) return;
      dragged.current = true;
      current.drag = canRate && Math.abs(x) > Math.abs(y) ? "swipe" : "other";
    }
    if (current.drag !== "swipe") return;
    if (!canRate) {
      // A key flipped the card while it was dragged.
      current.drag = "other";
      return putBack();
    }
    setPhase("dragging");
    setOffset(x);
  });

  const onPointerUp = useEffectEvent((event: PointerEvent) => {
    const current = press.current;
    if (current?.pointerId !== event.pointerId) return;
    press.current = null;
    if (current.drag !== "swipe") return;
    const x = event.clientX - current.x;
    if (!canRate || Math.abs(x) < SWIPE_LENGTH) return putBack();
    const rating = x > 0 ? "got-it" : "forgot";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return onRate(rating);
    setPhase("leaving");
    setOffset(x);
    setTimeout(() => onRate(rating), LEAVE_MS);
  });

  const onPointerCancel = useEffectEvent(cancel);

  // On the window, because a mouse can leave the card before its first move is reported.
  useEffect(() => {
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
    };
  }, []);

  // The browser also reports a click after a drag. A key press has no detail.
  const onClickCapture = (event: MouseEvent) => {
    if (dragged.current && event.detail !== 0) event.stopPropagation();
  };

  return {
    offset,
    phase,
    handlers: { ref, onPointerDown, onClickCapture },
  };
}
