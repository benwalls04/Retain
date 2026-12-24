import type { GoalChange, Progress } from "../../shared/goal.ts";
import { api } from "./client.ts";

export const loadProgress = (day: string) => api<Progress>("GET", `/progress?day=${day}`);

/** Changes the goal from this day on. Earlier days keep theirs. */
export const changeGoal = (change: GoalChange) => api("PUT", "/goal", change);
