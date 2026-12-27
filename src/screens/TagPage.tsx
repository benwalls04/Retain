import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import type { Card } from "../../shared/cards.ts";
import {
  cleanName,
  deleteMoves,
  depthOf,
  isWithinTag,
  lastLevel,
  MAX_LEVELS,
  parentOf,
  showPath,
} from "../../shared/tags.ts";
import { ApiError } from "../api/client.ts";
import type { useChangeTag } from "../api/queries.ts";
import { visibleTags } from "../tagTree.ts";
import { Icon } from "../ui/Icon.tsx";
import { Sheet } from "../ui/Sheet.tsx";
import { NameRow, TreeRow } from "../ui/TagTree.tsx";
import { useNewTag } from "../ui/useNewTag.tsx";

interface TagPageProps {
  cards: Card[];
  drafts: Card[];
  tags: string[];
  changeTag: ReturnType<typeof useChangeTag>;
  /** The tags that show the tags inside them. */
  expanded: string[];
  setExpanded: Dispatch<SetStateAction<string[]>>;
  scrollRef: RefObject<number>;
}

/** The Tags side of the Library, for looking through, renaming and deleting tags. */
export function TagPage(props: TagPageProps) {
  const { cards, drafts, tags, changeTag, expanded, setExpanded, scrollRef } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const [renaming, setRenaming] = useState<{ tag: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const newTag = useNewTag((tag) => {
    const parent = parentOf(tag);
    if (parent !== "") setExpanded((current) => [...new Set([...current, parent])]);
    setAdded(tag);
  });

  useLayoutEffect(() => {
    scroller.current!.scrollTop = scrollRef.current;
  }, [scrollRef]);

  // A refused name shows under its box, and any other failure above the tree.
  const nameTaken = changeTag.error instanceof ApiError && changeTag.error.status === 409;
  const problem =
    changeTag.isError &&
    !nameTaken &&
    `Can’t ${changeTag.variables.name === undefined ? "delete" : "rename"} this tag. Try again.`;

  const edit = (tag: string) => {
    if (changeTag.isPending) return;
    changeTag.reset();
    newTag.close();
    setRenaming({ tag, name: lastLevel(tag) });
  };

  const add = (parent: string) => {
    setRenaming(null);
    newTag.toggle(parent);
  };

  const rename = () => {
    if (!renaming || changeTag.isPending) return;
    const { tag, name } = renaming;
    if (cleanName(name) === "") return;
    if (cleanName(name) === lastLevel(tag)) {
      setRenaming(null);
      return;
    }
    changeTag.mutate({ tag, name }, { onSuccess: () => setRenaming(null) });
  };

  const remove = (tag: string) => {
    setDeleting(null);
    if (changeTag.isPending) return;
    changeTag.mutate({ tag }, { onSuccess: () => setRenaming(null) });
  };

  const toggle = (tag: string) => {
    if (expanded.includes(tag)) {
      const hides = (other: string) => other !== tag && isWithinTag(other, tag);
      // A name box is also where a failure shows, so it stays while its change is being saved.
      if (renaming && hides(renaming.tag)) {
        if (changeTag.isPending) return;
        setRenaming(null);
      }
      if (newTag.parent !== null && hides(newTag.parent)) {
        if (newTag.isAdding) return;
        newTag.close();
      }
    }
    // Otherwise the page would scroll to it whenever it shows again.
    setAdded(null);
    setExpanded((current) =>
      current.includes(tag) ? current.filter((other) => other !== tag) : [...current, tag],
    );
  };

  const typing = renaming !== null || newTag.parent !== null;

  return (
    <>
      {problem && (
        <p role="alert" className="flex-none pb-2 text-center text-sm text-danger">
          {problem}
        </p>
      )}
      <div
        ref={scroller}
        className={`-mx-6 min-h-0 flex-1 overflow-y-auto px-6 pb-6 ${typing ? "pointer-coarse:pb-[60dvh]" : ""}`}
        onScroll={(event) => {
          scrollRef.current = event.currentTarget.scrollTop;
        }}
      >
        <ul aria-label="Tags">
          {["", ...visibleTags(tags, expanded)].map((tag) => {
            const depth = depthOf(tag);
            return (
              <Fragment key={tag}>
                {renaming?.tag === tag ? (
                  <>
                    <NameRow
                      depth={depth}
                      label="Tag name"
                      name={renaming.name}
                      onChange={(name) => {
                        if (!changeTag.isPending) setRenaming({ tag, name });
                      }}
                      onSubmit={rename}
                      onCancel={() => setRenaming(null)}
                      action="Save"
                      problem={nameTaken ? "There is already a tag with this name here" : null}
                    >
                      <button
                        type="button"
                        aria-label={`Delete ${showPath(tag)}`}
                        className="grid size-11 flex-none cursor-pointer place-items-center text-danger"
                        onClick={() => setDeleting(tag)}
                      >
                        <Icon name="bin" />
                      </button>
                    </NameRow>
                    {depth < MAX_LEVELS && (
                      <TreeRow depth={depth + 1}>
                        <button
                          type="button"
                          className="flex min-h-[46px] cursor-pointer items-center gap-2.5 font-semibold text-accent"
                          onClick={() => add(tag)}
                        >
                          <Icon name="plus" />
                          Add a tag inside
                        </button>
                      </TreeRow>
                    )}
                  </>
                ) : (
                  <TreeRow depth={depth} reveal={tag === added}>
                    {tag === "" ? (
                      <>
                        <span className={`${nameClass} font-semibold`}>
                          <span className="w-[22px] flex-none" />
                          All cards
                        </span>
                        <button
                          type="button"
                          aria-label="Add a tag"
                          className="grid size-11 flex-none cursor-pointer place-items-center text-accent"
                          onClick={() => add("")}
                        >
                          <Icon name="plus" />
                        </button>
                      </>
                    ) : (
                      <>
                        <TagName
                          tag={tag}
                          open={expanded.includes(tag)}
                          onToggle={() => toggle(tag)}
                        />
                        <button
                          type="button"
                          aria-label={`Edit ${showPath(tag)}`}
                          className="grid size-11 flex-none cursor-pointer place-items-center text-muted"
                          onClick={() => edit(tag)}
                        >
                          <Icon name="edit" />
                        </button>
                      </>
                    )}
                  </TreeRow>
                )}
                {newTag.rowUnder(tag)}
              </Fragment>
            );
          })}
        </ul>
        {deleting !== null && (
          <DeleteSheet
            tag={deleting}
            cards={cards}
            drafts={drafts}
            tags={tags}
            onDelete={() => remove(deleting)}
            onClose={() => setDeleting(null)}
          />
        )}
      </div>
    </>
  );
}

const nameClass =
  "flex min-h-[46px] min-w-0 flex-1 items-center gap-2.5 text-left wrap-anywhere";

interface TagNameProps {
  tag: string;
  open: boolean;
  /** Shows or hides the tags inside it. */
  onToggle: () => void;
}

function TagName({ tag, open, onToggle }: TagNameProps) {
  return (
    <button
      type="button"
      aria-label={showPath(tag)}
      aria-expanded={open}
      className={`${nameClass} cursor-pointer`}
      onClick={onToggle}
    >
      <span className="grid w-[22px] flex-none place-items-center text-muted">
        <Icon name="go" className={`size-5 ${open ? "rotate-90" : ""}`} />
      </span>
      {lastLevel(tag)}
    </button>
  );
}

const count = (number: number, word: string) => `${number} ${word}${number === 1 ? "" : "s"}`;

interface DeleteSheetProps {
  tag: string;
  cards: Card[];
  drafts: Card[];
  tags: string[];
  onDelete: () => void;
  onClose: () => void;
}

function DeleteSheet({ tag, cards, drafts, tags, onDelete, onClose }: DeleteSheetProps) {
  const countOwn = (all: Card[]) => all.filter((card) => card.tags.includes(tag)).length;
  const ownCards = countOwn(cards);
  const ownDrafts = countOwn(drafts);
  const children = tags.filter((other) => parentOf(other) === tag);
  const parent = parentOf(tag);
  const moved = new Map(deleteMoves(tags, tag));
  const staying = tags.filter((other) => !moved.has(other));
  const combined = children.filter((child) => staying.includes(moved.get(child)!)).map(lastLevel);
  const total = ownCards + ownDrafts + children.length;
  const inside = [
    ownCards > 0 && count(ownCards, "card"),
    ownDrafts > 0 && count(ownDrafts, "draft"),
    children.length > 0 && count(children.length, "tag"),
  ]
    .filter(Boolean)
    .join(", ")
    .replace(/, ([^,]*)$/, " and $1");
  const question = `Delete “${lastLevel(tag)}”?`;

  return (
    <Sheet label={question} onClose={onClose}>
      <h2 className="text-xl font-semibold wrap-anywhere">{question}</h2>
      <div className="mt-1 mb-6 min-h-0 overflow-y-auto wrap-anywhere text-muted">
        <p>
          {inside === ""
            ? "There is nothing inside it."
            : `${inside} inside it ${total === 1 ? "moves" : "move"} up to ${showPath(parent)}. No cards are deleted.`}
        </p>
        {combined.length > 0 && (
          <p className="mt-2">
            {combined.map((name) => `“${name}”`).join(", ")}{" "}
            {combined.length === 1 ? "combines with the tag" : "combine with the tags"} already
            there. You can’t undo this.
          </p>
        )}
      </div>
      <button type="button" className="btn bg-danger text-on-danger" onClick={onDelete}>
        Delete tag
      </button>
      <button type="button" className="btn mt-3 bg-chip text-ink" onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}
