import { useRef, type ChangeEvent, type KeyboardEvent } from "react";
import { addTags, suggestTags } from "../tags.ts";

interface TagFieldProps {
  tags: string[];
  /** Text not added as a tag yet. */
  typed: string;
  /** The tags on every card, to suggest and to match in spelling. */
  known: string[];
  onChange: (change: { tags?: string[]; typedTag: string }) => void;
}

export function TagField({ tags, typed, known, onChange }: TagFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const suggestions = suggestTags(typed, known, tags);

  const change = (event: ChangeEvent<HTMLInputElement>) => {
    const text = event.target.value;
    const end = text.lastIndexOf(",");
    if (end === -1) onChange({ typedTag: text });
    else onChange({ tags: addTags(tags, text.slice(0, end), known), typedTag: text.slice(end + 1) });
  };

  const addOnEnter = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    // Enter would otherwise submit the form.
    event.preventDefault();
    if (!event.ctrlKey && !event.metaKey) {
      onChange({ tags: addTags(tags, typed, known), typedTag: "" });
    }
  };

  const choose = (tag: string) => {
    onChange({ tags: [...tags, tag], typedTag: "" });
    input.current?.focus();
  };

  const remove = (tag: string) => {
    onChange({ tags: tags.filter((other) => other !== tag), typedTag: typed });
    input.current?.focus();
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="field flex min-h-[74px] flex-wrap items-center gap-x-3 gap-y-2 outline-offset-2 outline-accent has-[input:focus-visible]:outline-2">
        {tags.map((tag) => (
          <button
            key={tag}
            type="button"
            aria-label={`Remove tag ${tag}`}
            className="chip"
            onClick={() => remove(tag)}
          >
            {tag.split("/").at(-1)} ×
          </button>
        ))}
        <input
          ref={input}
          type="text"
          aria-label="Add tag"
          placeholder="Add tag"
          autoCapitalize="none"
          autoComplete="off"
          enterKeyHint="enter"
          value={typed}
          onChange={change}
          onKeyDown={addOnEnter}
          className="min-w-0 flex-[1_1_6em] outline-none"
        />
      </div>
      {suggestions.length > 0 && (
        <ul aria-label="Matching tags" className="flex flex-wrap gap-[9px]">
          {suggestions.map((tag) => (
            <li key={tag} className="min-w-0">
              <button
                type="button"
                className="chip"
                // Keeps the phone's keyboard open.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(tag)}
              >
                {tag}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
