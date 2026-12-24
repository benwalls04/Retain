import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { depthOf, isWithinTag, MAX_LEVELS, searchTags, showPath } from "../../shared/tags.ts";
import { useTags } from "../api/queries.ts";
import { Column } from "./Column.tsx";
import { Icon } from "./Icon.tsx";
import { SearchField } from "./SearchField.tsx";
import { TagsProblem, TickRow, type Tick } from "./TagTree.tsx";
import { useNewTag } from "./useNewTag.tsx";

interface ChooseTagProps {
  /** The card's tag. An older card can have several. */
  tags: string[];
  /** Called with the card's new tag, or an empty list for none. */
  onChoose: (tags: string[]) => void;
  onClose: () => void;
}

/** The full-screen page for choosing or creating a card's tag. */
export function ChooseTag({ tags, onChoose, onClose }: ChooseTagProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const query = useTags();
  const [search, setSearch] = useState("");
  /** What the user ticked, or null while the card's own tag stands. */
  const [ticked, setTicked] = useState<string[] | null>(null);
  const [reveal, setReveal] = useState(tags[0]);
  const newTag = useNewTag((tag) => {
    setTicked([tag]);
    setReveal(tag);
    setSearch("");
  });

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // Otherwise the search box gets the focus and opens the phone's keyboard.
    element.focus();
    return () => element.close();
  }, []);

  const known = query.data;
  const shown = searchTags(known ?? [], search);
  // The card's tag may be gone, when it was renamed or deleted on another device.
  const current = ticked ?? tags.filter((tag) => known?.includes(tag));

  const tagGone = known !== undefined && !query.isFetching && current.length < tags.length;

  const tickOf = (tag: string): Tick => {
    if (tag === "") return current.length === 0 ? "on" : "part";
    if (current.includes(tag)) return "on";
    return current.some((other) => isWithinTag(other, tag)) ? "part" : "off";
  };

  const tick = (tag: string) => {
    newTag.close();
    const untick = tag === "" || (current.length === 1 && current[0] === tag);
    setTicked(untick ? [] : [tag]);
  };

  const done = async () => {
    // Without its parent, the box no longer shows.
    const { parent } = newTag;
    const boxShows = parent === "" || (parent !== null && known?.includes(parent));
    const added = boxShows ? await newTag.submit() : null;
    // The page may have been closed while the tag was being added.
    if (added === "failed" || !dialog.current) return;
    const chosen = added ? [added.tag] : (ticked ?? (tagGone ? current : null));
    if (chosen) onChoose(chosen);
    onClose();
  };

  // In the body, because the card's form can't hold fields that don't belong to it.
  return createPortal(
    // Escape is the keyboard's way to close it.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-label="Choose tag"
      onCancel={onClose}
      // The card's form is still around this in React, and would save the card.
      onKeyDown={(event) => event.stopPropagation()}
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
          <h2 className="font-semibold">Choose tag</h2>
          <button
            type="button"
            className="min-h-[42px] cursor-pointer rounded-field bg-accent px-[22px] text-sm font-semibold text-on-accent"
            // Keeps the phone's keyboard open in case adding a typed tag fails.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void done()}
          >
            Done
          </button>
        </div>
        <div className="flex-none px-6 pt-2 pb-2.5">
          <SearchField
            label="Search tags"
            value={search}
            onChange={(text) => {
              newTag.close();
              setSearch(text);
            }}
          />
        </div>
        <div
          className={`min-h-0 flex-1 overflow-y-auto px-6 pb-6 ${newTag.parent === null ? "" : "pointer-coarse:pb-[60dvh]"}`}
        >
          {known ? (
            <ul aria-label="Tags">
              {["", ...shown].map((tag) => (
                <Fragment key={tag}>
                  <TickRow
                    tag={tag}
                    tick={tickOf(tag)}
                    onTick={() => tick(tag)}
                    reveal={tag === reveal}
                  >
                    {depthOf(tag) < MAX_LEVELS && (
                      <button
                        type="button"
                        aria-label={`Add a tag inside ${showPath(tag)}`}
                        className="grid size-11 flex-none cursor-pointer place-items-center text-accent"
                        onClick={() => newTag.toggle(tag)}
                      >
                        <Icon name="plus" />
                      </button>
                    )}
                  </TickRow>
                  {newTag.rowUnder(tag)}
                </Fragment>
              ))}
            </ul>
          ) : (
            <TagsProblem query={query} />
          )}
          {known && shown.length === 0 && (
            <p className="mt-5 text-center text-sm text-muted">
              {search.trim() === "" ? "No tags yet" : "No matching tags"}. Tap + to add one.
            </p>
          )}
        </div>
      </Column>
    </dialog>,
    document.body,
  );
}
