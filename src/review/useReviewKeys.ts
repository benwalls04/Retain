import { useEffect, useEffectEvent } from "react";
import type { Rating } from "../../shared/review.ts";

const TYPING = "input, textarea, select, [contenteditable]";
const DIALOG = "dialog[open], [role=dialog], [role=alertdialog]";

/** Space or Enter flips. Left is Forgot and Right is Got it, matching where the buttons are. */
export function useReviewKeys(onFlip: () => void, onRate: (rating: Rating) => void): void {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const target = event.target instanceof Element ? event.target : document.body;
    if (target.closest(TYPING) || document.querySelector(DIALOG)) return;
    if (event.repeat) {
      // Holding Enter would otherwise press a focused button over and over.
      if (event.key === "Enter") event.preventDefault();
      return;
    }

    if (event.key === "ArrowLeft") onRate("forgot");
    else if (event.key === "ArrowRight") onRate("got-it");
    // A focused button or link keeps the keys that press it. Text scrolling inside a button can
    // have focus of its own, and then the button does not get them.
    else if (event.key === " " && !target.matches("button")) onFlip();
    else if (event.key === "Enter" && !target.matches("button, a")) onFlip();
    else return;
    event.preventDefault();
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
