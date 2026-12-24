import type { Card, CardState, Priority } from "../../shared/cards.ts";
import { isFiltering, noFilter, tagChoices, type CardFilter } from "../filters.ts";
import { Sheet } from "./Sheet.tsx";

export const priorities: Choice<Priority>[] = [
  { value: "low", name: "Low" },
  { value: "medium", name: "Medium" },
  { value: "high", name: "High" },
];

const states: Choice<CardState>[] = [
  { value: "active", name: "Active" },
  { value: "archived", name: "Archived" },
];

interface FilterSheetProps {
  /** The cards whose tags to offer. */
  cards: Card[];
  filter: CardFilter;
  onChange: (filter: CardFilter) => void;
  /** Called for any way of closing, except Show when `onShow` is given. */
  onClose: () => void;
  onShow?: () => void;
  /** How many cards the filter leaves. */
  count: number;
  /** Whether to offer Active and Archived. */
  withStates?: boolean;
}

export function FilterSheet(props: FilterSheetProps) {
  const { cards, filter, onChange, onClose, onShow = onClose, count, withStates = false } = props;
  const tags = tagChoices(cards, filter.tags).map(({ tag, name }) => ({ value: tag, name }));

  return (
    <Sheet label="Filter" onClose={onClose}>
      {/* Clear scrolls with the chips, so it never covers one. */}
      <div className="relative -mx-6 -mt-2.5 min-h-0 overflow-y-auto px-6 pt-2.5">
        {isFiltering(filter) && (
          <button
            type="button"
            className="absolute top-0 right-6 h-11 cursor-pointer font-semibold text-accent"
            onClick={() => onChange(noFilter)}
          >
            Clear
          </button>
        )}
        {tags.length > 0 && (
          <Chips
            title="Tags"
            choices={tags}
            chosen={filter.tags}
            onChange={(chosen) => onChange({ ...filter, tags: chosen })}
          />
        )}
        <Chips
          title="Priority"
          choices={priorities}
          chosen={filter.priorities}
          onChange={(chosen) => onChange({ ...filter, priorities: chosen })}
        />
        {withStates && (
          <Chips
            title="Show"
            choices={states}
            chosen={filter.states}
            onChange={(chosen) => onChange({ ...filter, states: chosen })}
          />
        )}
      </div>
      <button type="button" className="btn" onClick={onShow}>
        Show {count} {count === 1 ? "card" : "cards"}
      </button>
    </Sheet>
  );
}

interface Choice<Value extends string> {
  value: Value;
  name: string;
}

interface ChipsProps<Value extends string> {
  title: string;
  choices: Choice<Value>[];
  chosen: Value[];
  onChange: (chosen: Value[]) => void;
}

function Chips<Value extends string>({ title, choices, chosen, onChange }: ChipsProps<Value>) {
  const toggle = (value: Value) =>
    onChange(
      chosen.includes(value) ? chosen.filter((other) => other !== value) : [...chosen, value],
    );

  return (
    <fieldset className="mb-6">
      <legend className="text-muted">{title}</legend>
      <div className="mt-2.5 flex flex-wrap gap-[9px]">
        {choices.map(({ value, name }) => (
          <button
            key={value}
            type="button"
            aria-pressed={chosen.includes(value)}
            className="chip aria-pressed:bg-accent aria-pressed:text-on-accent"
            onClick={() => toggle(value)}
          >
            {name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
