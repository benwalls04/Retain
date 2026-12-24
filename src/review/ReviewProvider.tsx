import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useState, type ReactNode } from "react";
import { reviewSender } from "../api/queries.ts";
import { ReviewSession } from "./session.ts";

const SessionContext = createContext<ReviewSession | null>(null);

/** Keeps one review session for as long as the app is open. */
export function ReviewProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session] = useState(() => new ReviewSession(reviewSender(queryClient)));
  return <SessionContext value={session}>{children}</SessionContext>;
}

export function useReviewSession(): ReviewSession {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useReviewSession needs a ReviewProvider");
  return session;
}
