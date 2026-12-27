export interface Choice<Value extends string> {
  value: Value;
  name: string;
  /** A number to show after the name. */
  count?: number;
}

interface SegmentsProps<Value extends string> {
  /** What is being chosen, for screen readers. */
  label: string;
  /** Tells the browser which choices belong together. */
  group: string;
  choices: Choice<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  /** Gives up the focus after a tap or click, so the screen's own keys work straight away. */
  releaseFocus?: boolean;
  /** A smaller look, for use inside a draft. */
  compact?: boolean;
}

/** A row of choices, one of which is always chosen. */
export function Segments<Value extends string>(props: SegmentsProps<Value>) {
  const { label, group, choices, value: chosen, onChange, releaseFocus, compact } = props;
  return (
    <fieldset
      className={`flex flex-none bg-chip ${compact ? "rounded-[16px] p-[3px] text-sm" : "rounded-field p-1"}`}
    >
      <legend className="sr-only">{label}</legend>
      {choices.map(({ value, name, count }) => (
        <label
          key={value}
          className={`relative flex-1 cursor-pointer text-center outline-offset-2 outline-accent has-checked:bg-segment has-checked:font-semibold has-focus-visible:outline-2 ${compact ? "min-h-10 rounded-[13px] p-2" : "rounded-[16px] p-3"}`}
        >
          <input
            type="radio"
            name={group}
            value={value}
            checked={chosen === value}
            onChange={() => onChange(value)}
            // Only a focus that came from the keyboard is visible.
            onFocus={({ currentTarget }) => {
              if (releaseFocus && !currentTarget.matches(":focus-visible")) currentTarget.blur();
            }}
            className="sr-only"
          />
          {name}
          {count !== undefined && <span className="ml-0.5 font-medium text-muted"> {count}</span>}
        </label>
      ))}
    </fieldset>
  );
}
