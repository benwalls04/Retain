import type { Priority } from "../../shared/cards.ts";
import type { Choice } from "./Segments.tsx";

export const priorities: Choice<Priority>[] = [
  { value: "low", name: "Low" },
  { value: "medium", name: "Medium" },
  { value: "high", name: "High" },
];
