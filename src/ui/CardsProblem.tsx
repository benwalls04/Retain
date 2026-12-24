import type { useCards } from "../api/queries.ts";
import { Message } from "./Message.tsx";

/** Stands in for cards that haven't loaded: nothing at first, then a way to try again. */
export function CardsProblem({ query }: { query: ReturnType<typeof useCards> }) {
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
