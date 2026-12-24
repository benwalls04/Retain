import type { Progress } from "../../shared/goal.ts";

/** Progress toward today's goal. The count keeps rising after the bar is full. */
export function GoalBar({ progress: { goal, reviewCount } }: { progress: Progress }) {
  return (
    <>
      <progress
        aria-label="Daily goal"
        value={Math.min(reviewCount, goal)}
        max={goal}
        className="h-[5px] min-w-0 flex-1 appearance-none overflow-hidden rounded-full border-0 bg-line [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-accent"
      />
      <span className="text-muted">
        {reviewCount}/{goal}
      </span>
    </>
  );
}
