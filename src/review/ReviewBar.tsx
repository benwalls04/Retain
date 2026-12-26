import type { Progress } from "../../shared/goal.ts";
import { useTags } from "../api/queries.ts";
import { isFiltering, shortName, type CardFilter } from "../filters.ts";
import { priorities } from "../ui/priorities.ts";
import { Icon } from "../ui/Icon.tsx";
import { GoalBar } from "./GoalBar.tsx";
import type { ReviewList } from "./session.ts";

interface ReviewBarProps {
  list: ReviewList;
  progress?: Progress;
  filter: CardFilter;
  /** How many cards the filtered review has left. */
  left: number;
  /** Goes up whenever a filtered review starts or ends. */
  run: number;
  onOpenFilter: () => void;
  onChangeFilter: (filter: CardFilter) => void;
}

/** The row above the card: the daily goal, or what the review is narrowed to. Missed has only the goal. */
export function ReviewBar(props: ReviewBarProps) {
  const { list, progress, filter, left, run, onOpenFilter, onChangeFilter } = props;
  const filtering = list === "all" && isFiltering(filter);
  return (
    <div className="-mt-1.5 mb-3 flex h-[38px] flex-none items-center gap-3 text-xs">
      {filtering ? (
        <>
          <FilterChips filter={filter} onChange={onChangeFilter} />
          <span className="flex-none text-muted">{left} left</span>
        </>
      ) : progress ? (
        <GoalBar progress={progress} />
      ) : (
        <span className="flex-1" />
      )}
      {list === "all" && (
        <button
          // A new button for each run doesn't have the focus, so Space flips the card again.
          key={run}
          type="button"
          aria-label={filtering ? "Filter, on" : "Filter"}
          className="-mr-[11px] -ml-2 grid size-11 flex-none cursor-pointer place-items-center"
          onClick={onOpenFilter}
        >
          <Icon name="filter" />
        </button>
      )}
    </div>
  );
}

interface FilterChipsProps {
  filter: CardFilter;
  onChange: (filter: CardFilter) => void;
}

/** One chip for each choice, which removes it. */
function FilterChips({ filter, onChange }: FilterChipsProps) {
  const { data: tags = [] } = useTags();
  const chips = [
    ...filter.tags.map((tag) => ({
      key: `tag ${tag}`,
      name: shortName(tag, tags),
      without: { ...filter, tags: filter.tags.filter((other) => other !== tag) },
    })),
    ...priorities
      .filter(({ value }) => filter.priorities.includes(value))
      .map(({ value, name }) => ({
        key: `priority ${value}`,
        name,
        without: { ...filter, priorities: filter.priorities.filter((other) => other !== value) },
      })),
  ];
  return (
    // The padding leaves room for the focus outline, which scrolling would cut off.
    <div className="-m-1 flex min-w-0 flex-1 gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
      {chips.map(({ key, name, without }) => (
        <button
          key={key}
          type="button"
          aria-label={`Remove ${name}`}
          className="chip max-w-none flex-none bg-accent whitespace-nowrap text-on-accent"
          onClick={() => onChange(without)}
        >
          {name} ×
        </button>
      ))}
    </div>
  );
}
