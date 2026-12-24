import type { CardState } from "../../shared/cards.ts";
import { isWithinTag, withParents } from "../../shared/tags.ts";
import { useTags } from "../api/queries.ts";
import { isFiltering, noFilter, toggleTag, type CardFilter } from "../filters.ts";
import { priorities } from "./priorities.ts";
import type { Choice } from "./Segments.tsx";
import { Sheet } from "./Sheet.tsx";
import { TagsProblem, TickRow, type Tick } from "./TagTree.tsx";

const states: Choice<CardState>[] = [
  { value: "active", name: "Active" },
  { value: "archived", name: "Archived" },
];

interface FilterSheetProps {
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
  const { filter, onChange, onClose, onShow = onClose, count, withStates = false } = props;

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
        <TagTicks chosen={filter.tags} onChange={(tags) => onChange({ ...filter, tags })} />
      </div>
      <button type="button" className="btn" onClick={onShow}>
        Show {count} {count === 1 ? "card" : "cards"}
      </button>
    </Sheet>
  );
}

interface TagTicksProps {
  chosen: string[];
  onChange: (chosen: string[]) => void;
}

function TagTicks({ chosen, onChange }: TagTicksProps) {
  const query = useTags();

  const tickOf = (tag: string): Tick => {
    if (tag === "") return chosen.length === 0 ? "on" : "off";
    if (chosen.includes(tag)) return "on";
    return chosen.some((other) => isWithinTag(tag, other)) ? "part" : "off";
  };

  return (
    <fieldset className="mb-4">
      <legend className="mb-1.5 text-muted">Tags</legend>
      {query.data ? (
        <ul>
          {/* A chosen tag that is gone, such as one renamed on another device, can be unticked. */}
          {["", ...withParents([...query.data, ...chosen])].map((tag) => (
            <TickRow
              key={tag}
              tag={tag}
              tick={tickOf(tag)}
              onTick={() => onChange(tag === "" ? [] : toggleTag(chosen, tag))}
            />
          ))}
        </ul>
      ) : (
        <TagsProblem query={query} />
      )}
    </fieldset>
  );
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
