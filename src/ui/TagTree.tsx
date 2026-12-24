import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { depthOf, lastLevel, showPath } from "../../shared/tags.ts";
import type { useTags } from "../api/queries.ts";
import { Icon } from "./Icon.tsx";

interface TreeRowProps {
  /** How many levels in the row sits. "All cards" is at 0. */
  depth: number;
  /** Scrolls the row into view when this becomes true. */
  reveal?: boolean;
  className?: string;
  children: ReactNode;
}

/** One row of the tag tree, with a faint line for each level above it. */
export function TreeRow({ depth, reveal = false, className = "", children }: TreeRowProps) {
  const row = useRef<HTMLLIElement>(null);
  // Not a layout effect, because the page around the tree may only open after those.
  useEffect(() => {
    if (reveal) row.current!.scrollIntoView({ block: "nearest" });
  }, [reveal]);
  return (
    <li ref={row} className={`tree-row ${className}`} style={{ "--depth": depth } as CSSProperties}>
      {children}
    </li>
  );
}

/** "part" is a light tick, for a tag that comes with a ticked one. */
export type Tick = "on" | "part" | "off";

const boxes: Record<Tick, string> = {
  on: "border-accent bg-accent text-on-accent",
  part: "border-accent bg-chip text-accent",
  off: "border-muted",
};

interface TickRowProps {
  /** The tag, or "" for "All cards". */
  tag: string;
  tick: Tick;
  onTick: () => void;
  reveal?: boolean;
  /** Shown at the end of the row. */
  children?: ReactNode;
}

export function TickRow({ tag, tick, onTick, reveal = false, children }: TickRowProps) {
  return (
    <TreeRow depth={depthOf(tag)} reveal={reveal}>
      <label
        className={`relative flex min-h-[46px] min-w-0 flex-1 cursor-pointer items-center gap-2.5 wrap-anywhere ${tag === "" ? "font-semibold" : ""}`}
      >
        <input
          type="checkbox"
          aria-label={showPath(tag)}
          checked={tick === "on"}
          ref={(input) => {
            // Read out as partly ticked. It has no attribute in HTML.
            if (input) input.indeterminate = tick === "part";
          }}
          onChange={onTick}
          className="peer sr-only"
        />
        <span
          className={`grid size-[22px] flex-none place-items-center rounded-[7px] border-[1.7px] outline-offset-2 outline-accent peer-focus-visible:outline-2 ${boxes[tick]}`}
        >
          {tick !== "off" && <Icon name="check" className="size-4 [&_path]:stroke-[2.6]" />}
        </span>
        <span>{tag === "" ? "All cards" : lastLevel(tag)}</span>
      </label>
      {children}
    </TreeRow>
  );
}

interface NameRowProps {
  depth: number;
  label: string;
  placeholder?: string;
  name: string;
  onChange: (name: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  /** The name of the button that submits. */
  action: string;
  /** Shown under the box. */
  problem?: string | null;
  /** Shown between the box and the button. */
  children?: ReactNode;
}

/** A box in the tree for typing a tag's name. */
export function NameRow(props: NameRowProps) {
  const { depth, label, placeholder, name, onChange, onSubmit, onCancel, action } = props;
  const { problem, children } = props;
  const input = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    const box = input.current!;
    box.focus();
    // Clear of the phone's keyboard, which covers the lower half.
    const block = matchMedia("(pointer: coarse)").matches ? "start" : "nearest";
    box.scrollIntoView({ block });
  }, []);

  return (
    <>
      <TreeRow depth={depth} className="gap-2 py-1">
        <input
          ref={input}
          type="text"
          aria-label={label}
          placeholder={placeholder}
          autoCapitalize="none"
          autoComplete="off"
          enterKeyHint="done"
          value={name}
          onChange={(event) => {
            const box = event.target;
            // Changing the text of an unfinished composition would break it.
            if ((event.nativeEvent as InputEvent).isComposing) {
              onChange(box.value);
              return;
            }
            // Setting other text moves the cursor to the end, so it is put back.
            const cursor = box.selectionStart;
            const lower = box.value.toLowerCase();
            if (lower !== box.value) {
              box.value = lower;
              box.setSelectionRange(cursor, cursor);
            }
            onChange(lower);
          }}
          onCompositionEnd={(event) => onChange(event.currentTarget.value.toLowerCase())}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key !== "Enter" && event.key !== "Escape") return;
            // Escape would otherwise also close the page around the tree.
            event.preventDefault();
            if (event.key === "Enter") onSubmit();
            else onCancel();
          }}
          className="h-11 min-w-0 flex-1 scroll-mt-24 rounded-[14px] bg-card px-3.5 outline-2 -outline-offset-2 outline-accent"
        />
        {children}
        <button
          type="button"
          className="min-h-11 flex-none cursor-pointer rounded-field bg-accent px-4 text-sm font-semibold text-on-accent"
          // Keeps the phone's keyboard open.
          onMouseDown={(event) => event.preventDefault()}
          onClick={onSubmit}
        >
          {action}
        </button>
      </TreeRow>
      {problem && (
        <TreeRow depth={depth} className="pb-2 text-xs text-danger">
          <span role="alert">{problem}</span>
        </TreeRow>
      )}
    </>
  );
}

/** Stands in for tags that haven't loaded: nothing at first, then a way to try again. */
export function TagsProblem({ query }: { query: ReturnType<typeof useTags> }) {
  // Counts rather than isError, which is false again while a retry runs.
  if (query.failureCount === 0 && query.errorUpdateCount === 0) return null;
  return (
    <div className="flex items-center justify-between py-1">
      Can’t load your tags
      <button
        type="button"
        className="h-11 cursor-pointer font-semibold text-accent disabled:opacity-60"
        disabled={query.isFetching}
        onClick={() => void query.refetch()}
      >
        Try again
      </button>
    </div>
  );
}
