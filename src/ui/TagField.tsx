import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { matchingTags, showPath, toPath } from "../tags.ts";
import { Icon } from "./Icon.tsx";
import { NewTag } from "./NewTag.tsx";

interface TagFieldProps {
  tags: string[];
  /** Text that narrows the list of tags. */
  typed: string;
  /** The tags on every card. */
  known: string[];
  /** Whether `known` has loaded. */
  loaded: boolean;
  /** Whether `known` could not load. */
  failed: boolean;
  /** Whether the card is being saved, so that it can't change. */
  saving: boolean;
  onChange: (change: { tags?: string[]; typedTag: string }) => void;
}

/** The tags on a card, a list of the other tags to choose from, and a way to create one. */
export function TagField(props: TagFieldProps) {
  const { tags, typed, known, loaded, failed, saving, onChange } = props;
  const field = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  /** Whether the text field is being pressed. */
  const pressed = useRef(false);
  const [listing, setListing] = useState(false);
  const [creating, setCreating] = useState(false);
  // A tag just created for this card counts too, along with the levels above it.
  const inUse = [...known, ...tags];
  const matches = matchingTags(typed, inUse, tags);
  const alreadyAdded = tags.some((tag) => tag.toLowerCase() === toPath(typed).toLowerCase());

  let problem: string | null = null;
  if (typed.trim() !== "") {
    if (failed) problem = "Can’t load your tags";
    else if (listing && loaded && matches.length === 0) {
      problem = alreadyAdded ? "Already on this card" : "No matching tags";
    }
  }

  // Hides the list when the user moves on. After a press that waits for the click, because hiding
  // the list sooner would move what is being pressed.
  useEffect(() => {
    if (!listing) return;
    let pressing = false;
    const hideIfOutside = (event: Event) => {
      // The path, because a chosen tag is no longer in the field by now.
      if (!event.composedPath().includes(field.current!)) setListing(false);
    };
    const onPress = () => {
      pressing = true;
    };
    const onRelease = () => {
      pressing = false;
    };
    const onFocus = (event: Event) => {
      if (!pressing) hideIfOutside(event);
    };
    const onClick = (event: Event) => {
      pressing = false;
      hideIfOutside(event);
    };
    document.addEventListener("pointerdown", onPress);
    document.addEventListener("pointercancel", onRelease);
    document.addEventListener("keydown", onRelease);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("pointercancel", onRelease);
      document.removeEventListener("keydown", onRelease);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("click", onClick);
    };
  }, [listing]);

  // The phone's keyboard would otherwise cover the list. Again once the tags have loaded, because
  // there is no room to scroll before the list shows.
  useEffect(() => {
    if (listing && matchMedia("(pointer: coarse)").matches) field.current?.scrollIntoView();
  }, [listing, loaded]);

  const add = (tag: string) => {
    onChange({ tags: tags.includes(tag) ? tags : [...tags, tag], typedTag: "" });
  };

  const choose = (tag: string) => {
    add(tag);
    input.current?.focus();
  };

  const chooseOnEnter = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    // Enter would otherwise submit the form.
    event.preventDefault();
    if (event.ctrlKey || event.metaKey || typed.trim() === "") return;
    if (alreadyAdded) onChange({ typedTag: "" });
    else if (matches[0] !== undefined) choose(matches[0]);
  };

  const remove = (tag: string) => {
    onChange({ tags: tags.filter((other) => other !== tag), typedTag: typed });
    input.current?.focus();
  };

  return (
    <div ref={field} className="flex scroll-mt-2 flex-col gap-2.5">
      <div className="field flex min-h-[74px] items-center gap-3 outline-offset-2 outline-accent has-[input:focus-visible]:outline-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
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
            onPointerDown={() => {
              pressed.current = true;
            }}
            onPointerCancel={() => {
              pressed.current = false;
            }}
            // A press shows the list on its click. On focus, which comes first, the list would
            // scroll the field away from the finger, and the click would land elsewhere.
            onFocus={() => {
              if (!pressed.current) setListing(true);
            }}
            onClick={() => {
              pressed.current = false;
              setListing(true);
            }}
            onChange={(event) => {
              setListing(true);
              onChange({ typedTag: event.target.value });
            }}
            onKeyDown={chooseOnEnter}
            className="min-w-0 flex-[1_1_6em] outline-none"
          />
        </div>
        <button
          type="button"
          aria-label="New tag"
          aria-disabled={saving}
          className="-my-2 -mr-2.5 grid size-11 flex-none cursor-pointer place-items-center"
          onClick={() => !saving && setCreating(true)}
        >
          <Icon name="plus" />
        </button>
      </div>
      {listing && matches.length > 0 && (
        // The height cuts through a row, which shows that there is more.
        <ul
          data-tag-list
          aria-label="Tags"
          className="-m-1 flex max-h-[212px] flex-wrap gap-[9px] overflow-y-auto p-1"
        >
          {matches.map((tag) => (
            <li key={tag} className="min-w-0">
              <button
                type="button"
                className="chip"
                // Keeps the phone's keyboard open.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(tag)}
              >
                {showPath(tag)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {problem !== null && (
        <output data-tag-list className="px-5 text-sm text-muted">
          {problem}
        </output>
      )}
      {creating && (
        <NewTag
          typed={typed}
          known={inUse}
          onAdd={(tag) => {
            add(tag);
            setCreating(false);
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}
