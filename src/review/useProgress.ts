import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { dayOf } from "../../shared/review.ts";
import { useSavedProgress } from "../api/queries.ts";
import { useReviewSession } from "./ReviewProvider.tsx";

/** The current local day. Changes by itself at 4 AM, or on returning to the app after that. */
function useToday(): string {
  const [today, setToday] = useState(() => dayOf(Date.now()));
  useEffect(() => {
    const check = () => setToday(dayOf(Date.now()));
    const timer = setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return today;
}

/** Today's progress, counting ratings that are still being saved. Undefined until it is loaded. */
export function useProgress() {
  const session = useReviewSession();
  const today = useToday();
  const { data, dataUpdatedAt, ...query } = useSavedProgress(today);
  const { progress } = useSyncExternalStore(session.subscribe, session.getState);

  const { goal, reviewCount, earlierStreak } = data ?? {};
  // Runs before painting, so the numbers never show without the waiting ratings.
  useLayoutEffect(() => {
    if (goal === undefined || reviewCount === undefined || earlierStreak === undefined) return;
    session.setProgress({ day: today, goal, reviewCount, earlierStreak });
  }, [session, today, goal, reviewCount, earlierStreak, dataUpdatedAt]);

  return { ...query, progress: progress?.day === today ? progress : undefined };
}
