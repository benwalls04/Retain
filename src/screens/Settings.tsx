import { GOAL_STEP, HIGHEST_GOAL, LOWEST_GOAL, streakOf } from "../../shared/goal.ts";
import { dayOf } from "../../shared/review.ts";
import { useChangeGoal } from "../api/queries.ts";
import { useProgress } from "../review/useProgress.ts";
import { Icon } from "../ui/Icon.tsx";
import { Message } from "../ui/Message.tsx";

export function Settings() {
  return (
    <>
      <h1 className="sr-only">Settings</h1>
      <GoalSettings />
    </>
  );
}

function GoalSettings() {
  const { progress, ...query } = useProgress();
  const { changeGoal, failed } = useChangeGoal();

  if (!progress) {
    // Counts rather than isError, which is false again while a retry runs.
    if (query.failureCount === 0 && query.errorUpdateCount === 0) return null;
    return (
      <Message
        text="Can’t load your goal"
        action={{
          label: "Try again",
          onClick: () => void query.refetch(),
          disabled: query.isFetching,
        }}
      />
    );
  }

  const { goal } = progress;
  const streak = streakOf(progress);
  // Works out the day on every tap, because the one on screen can be a moment behind at 4 AM.
  const setGoal = (next: number) => changeGoal({ goal: next, day: dayOf(Date.now()) });
  return (
    <>
      <div className="rounded-panel bg-card px-5 py-1">
        <div className="flex min-h-[72px] items-center justify-between">
          Daily goal
          <div className="flex items-center gap-3">
            <GoalButton
              name="minus"
              label="Lower the goal"
              disabled={goal - GOAL_STEP < LOWEST_GOAL}
              onClick={() => setGoal(goal - GOAL_STEP)}
            />
            <output className="min-w-8 text-center font-bold">{goal}</output>
            <GoalButton
              name="plus"
              label="Raise the goal"
              disabled={goal + GOAL_STEP > HIGHEST_GOAL}
              onClick={() => setGoal(goal + GOAL_STEP)}
            />
          </div>
        </div>
        <div className="flex min-h-[72px] items-center justify-between border-t border-line">
          Streak
          <span className="text-muted">
            {streak} {streak === 1 ? "day" : "days"}
          </span>
        </div>
      </div>
      {failed && (
        <p role="alert" className="mt-3 px-5 text-xs text-danger">
          Couldn’t save the goal. Try again.
        </p>
      )}
    </>
  );
}

interface GoalButtonProps {
  name: "minus" | "plus";
  label: string;
  disabled: boolean;
  onClick: () => void;
}

function GoalButton({ name, label, disabled, onClick }: GoalButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      className="grid size-11 flex-none cursor-pointer place-items-center rounded-full bg-chip disabled:cursor-default disabled:opacity-60"
      onClick={onClick}
    >
      <Icon name={name} />
    </button>
  );
}
