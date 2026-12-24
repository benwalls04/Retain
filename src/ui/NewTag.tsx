import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { newTag, showPath, withParents } from "../tags.ts";
import { Column } from "./Column.tsx";
import { Icon } from "./Icon.tsx";

interface NewTagProps {
  /** The name to start with. */
  typed: string;
  /** The tags it can go inside, and whose spelling it takes. */
  known: string[];
  onAdd: (tag: string) => void;
  onClose: () => void;
}

/** A full-screen pop-up for creating a tag. The phone's keyboard could cover a smaller one. */
export function NewTag({ typed, known, onAdd, onClose }: NewTagProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lastName = useRef<HTMLInputElement>(null);
  const [names, setNames] = useState([typed]);
  const [parent, setParent] = useState("");
  const tag = newTag(parent, names, known);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  // On opening, and in each added box.
  useLayoutEffect(() => lastName.current?.focus(), [names.length]);

  const add = () => {
    if (tag !== "") onAdd(tag);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // The card's form is still around this in React, and would save the card.
    event.stopPropagation();
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    if (!(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    add();
  };

  // In the body, because the card's form can't hold fields that don't belong to it.
  return createPortal(
    // Escape is the keyboard's way to close it.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={dialog}
      aria-label="New tag"
      onCancel={onClose}
      onKeyDown={onKeyDown}
      className="fixed inset-0 h-dvh max-h-none w-full max-w-none bg-page text-ink outline-none"
    >
      <Column>
        <div className="flex h-16 flex-none items-center justify-between gap-3 px-6">
          <button
            type="button"
            aria-label="Close"
            className="-ml-2.5 grid size-11 flex-none cursor-pointer place-items-center"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
          <h2 className="font-semibold">New tag</h2>
          <button
            type="button"
            aria-disabled={tag === ""}
            className="min-h-[42px] cursor-pointer rounded-field bg-accent px-[22px] text-sm font-semibold text-on-accent aria-disabled:cursor-default aria-disabled:opacity-60"
            onClick={add}
          >
            Add
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-6 pt-2 pb-6">
          <output
            aria-label="Result"
            className="min-h-[34px] flex-none text-xl font-medium wrap-anywhere"
          >
            {showPath(tag)}
          </output>
          {names.map((name, index) => (
            <input
              // Boxes are only ever added at the end.
              // oxlint-disable-next-line react/no-array-index-key
              key={index}
              ref={index === names.length - 1 ? lastName : undefined}
              type="text"
              aria-label={index === 0 ? "Name" : `Name, level ${index + 1}`}
              placeholder="Name"
              autoCapitalize="none"
              autoComplete="off"
              enterKeyHint="done"
              value={name}
              onChange={(event) => setNames(names.with(index, event.target.value))}
              className="field flex-none"
              // Each level sits a little further in, up to a point.
              style={{ marginLeft: Math.min(index, 4) * 20 }}
            />
          ))}
          <button
            type="button"
            className="h-11 flex-none cursor-pointer self-start font-semibold text-accent"
            // Keeps the phone's keyboard open.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setNames([...names, ""])}
          >
            Add level
          </button>
          <fieldset className="flex-none">
            <legend className="text-muted">Inside</legend>
            <div className="mt-2.5 flex flex-wrap gap-[9px]">
              {["", ...withParents(known)].map((place) => (
                <button
                  key={place}
                  type="button"
                  aria-pressed={place === parent}
                  className="chip aria-pressed:bg-accent aria-pressed:text-on-accent"
                  onClick={() => setParent(place)}
                >
                  {place === "" ? "Top level" : showPath(place)}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      </Column>
    </dialog>,
    document.body,
  );
}
