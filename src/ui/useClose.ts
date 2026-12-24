import { useRef } from "react";
import { useLocation, useNavigate } from "react-router";

/**
 * Goes back to the screen before this one, or to `fallback` when this one was opened directly.
 * Only the first call counts, because going back takes a moment and a second would go too far.
 */
export function useClose(fallback: string): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  // The first page of a visit has the key "default", and nothing of the app to go back to.
  const closedKey = useRef<string>(null);
  return () => {
    if (closedKey.current === location.key) return;
    closedKey.current = location.key;
    void (location.key === "default" ? navigate(fallback, { replace: true }) : navigate(-1));
  };
}
