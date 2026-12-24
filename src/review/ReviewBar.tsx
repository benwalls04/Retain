import type { Card } from "../../shared/cards.ts";
import type { Progress } from "../../shared/goal.ts";
import { isFiltering, tagChoices, type CardFilter } from "../filters.ts";
import { priorities } from "../ui/FilterSheet.tsx";
import { Icon } from "../ui/Icon.tsx";
import { GoalBar } from "./GoalBar.tsx";

interface ReviewBarProps {
  cards: Card[];
  progress?: Progress;
  filter: CardFilter;
  /** How many cards the filtered review has left. */
  left: number;
  /** Goes up whenever a filtered review starts or ends. */
  run: number;
  onOpenFilter: () => void;
  onChangeFilter: (filter: CardFilter) => void;
}

/** The row above the card: the daily goal, or what the review is narrowed to. */
export function ReviewBar(props: ReviewBarProps) {
  const { cards, progress, filter, left, run, onOpenFilter, onChangeFilter } = props;
  const filtering = isFiltering(filter);
  return (
    <div className="-mt-1.5 mb-3 flex h-[38px] flex-none items-center gap-3 text-xs">
      {filtering ? (
        <>
          <FilterChips cards={cards} filter={filter} onChange={onChangeFilter} />
          <span className="flex-none text-muted">{left} left</span>
        </>
      ) : progress ? (
        <GoalBar progress={progress} />
      ) : (
        <span className="flex-1" />
      )}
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
    </div>
  );
}

interface FilterChipsProps {
  cards: Card[];
  filter: CardFilter;
  onChange: (filter: CardFilter) => void;
}

/** One chip for each choice, which removes it. */
function FilterChips({ cards, filter, onChange }: FilterChipsProps) {
  const chips = [
    ...tagChoices(cards, filter.tags)
      .filter(({ tag }) => filter.tags.includes(tag))
      .map(({ tag, name }) => ({
        key: `tag ${tag}`,
        name,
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
