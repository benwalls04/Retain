import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Card } from "../../shared/cards.ts";
import { showPath, type TagMoves } from "../../shared/tags.ts";
import {
  useCards,
  useChangeTag,
  useDraftCards,
  useTags,
  type OnTagMoved,
} from "../api/queries.ts";
import { followTags, isFiltering, matchesFilter, matchesSearch, noFilter } from "../filters.ts";
import { followExpanded } from "../tagTree.ts";
import { CardsProblem } from "../ui/CardsProblem.tsx";
import { FilterSheet } from "../ui/FilterSheet.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Message } from "../ui/Message.tsx";
import { SearchField } from "../ui/SearchField.tsx";
import { Segments, type Choice } from "../ui/Segments.tsx";
import { TagsProblem } from "../ui/TagTree.tsx";
import type { DraftList } from "../useDrafts.ts";
import { Drafts } from "./Drafts.tsx";
import type { EditDraft } from "./EditCardScreen.tsx";
import { TagPage } from "./TagPage.tsx";

type Side = "cards" | "drafts" | "tags";

/** What the Library shows. Used above the screens, so that it survives leaving the Library. */
export function useLibraryView() {
  const [side, setSide] = useState<Side>("cards");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(noFilter);
  const scrollRef = useRef(0);
  const [expanded, setExpanded] = useState<string[]>([]);
  const tagScrollRef = useRef(0);
  const [draft, setDraft] = useState<EditDraft>(null);

  /** Keeps the filter and the expanded tags right after a tag was renamed or deleted. */
  const follow = (moves: TagMoves, before: string[], deleted?: string) => {
    setFilter((current) => ({ ...current, tags: followTags(current.tags, moves, deleted) }));
    setExpanded((current) => followExpanded(current, moves, before, deleted));
  };

  return {
    side,
    setSide,
    search,
    setSearch,
    filter,
    setFilter,
    scrollRef,
    expanded,
    setExpanded,
    tagScrollRef,
    draft,
    setDraft,
    follow,
  };
}

export type LibraryView = ReturnType<typeof useLibraryView>;

interface LibraryProps {
  view: LibraryView;
  drafts: DraftList;
  /** Called after a tag was renamed or deleted, even if the user has left by then. */
  onTagMoved: OnTagMoved;
}

export function Library({ view, drafts, onTagMoved }: LibraryProps) {
  const { side, setSide, setDraft } = view;
  const query = useCards();

  // Being here again means that an edit was saved or given up.
  useLayoutEffect(() => {
    setDraft(null);
  }, [setDraft]);

  const sides: Choice<Side>[] = [
    { value: "cards", name: "Cards" },
    { value: "drafts", name: "Drafts", count: drafts.cards.length || undefined },
    { value: "tags", name: "Tags" },
  ];

  return (
    <>
      <h1 className="sr-only">Library</h1>
      {!query.data ? (
        <CardsProblem query={query} />
      ) : (
        <>
          <div className="mb-3 flex-none">
            <Segments label="Show" group="side" choices={sides} value={side} onChange={setSide} />
          </div>
          {side === "cards" ? (
            <CardList cards={query.data} view={view} />
          ) : side === "drafts" ? (
            <Drafts drafts={drafts} />
          ) : (
            <Tags cards={query.data} view={view} drafts={drafts} onTagMoved={onTagMoved} />
          )}
        </>
      )}
    </>
  );
}

function Tags({ cards, view, drafts, onTagMoved }: LibraryProps & { cards: Card[] }) {
  const query = useTags();
  const draftQuery = useDraftCards();
  const changeTag = useChangeTag(onTagMoved);
  if (!query.data) return <TagsProblem query={query} />;
  // Without them, the question before deleting a tag would count too few.
  if (!draftQuery.data) return <CardsProblem query={draftQuery} />;
  return (
    <TagPage
      cards={cards}
      drafts={drafts.cards}
      tags={query.data}
      changeTag={changeTag}
      expanded={view.expanded}
      setExpanded={view.setExpanded}
      scrollRef={view.tagScrollRef}
    />
  );
}

function CardList({ cards, view }: { cards: Card[]; view: LibraryView }) {
  const { search, setSearch, filter, setFilter, scrollRef } = view;
  const [choosing, setChoosing] = useState(false);
  const list = useRef<HTMLUListElement>(null);

  const matching = cards
    .filter((card) => matchesFilter(card, filter) && matchesSearch(card, search))
    .reverse();

  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = scrollRef.current;
  }, [scrollRef]);

  const backToTop = () => {
    scrollRef.current = 0;
    if (list.current) list.current.scrollTop = 0;
  };

  const changeSearch = (text: string) => {
    setSearch(text);
    backToTop();
  };

  const changeFilter = (next: typeof filter) => {
    setFilter(next);
    backToTop();
  };

  const clear = () => {
    changeSearch("");
    changeFilter(noFilter);
  };

  const filtering = isFiltering(filter);

  return (
    <>
      <div className="mb-2 flex flex-none items-center gap-3">
        <SearchField label="Search" value={search} onChange={changeSearch} />
        <button
          type="button"
          aria-label={filtering ? "Filter, on" : "Filter"}
          className={`grid size-11 flex-none cursor-pointer place-items-center rounded-full ${filtering ? "bg-accent text-on-accent" : ""}`}
          onClick={() => setChoosing(true)}
        >
          <Icon name="filter" />
        </button>
      </div>
      {matching.length > 0 ? (
        <ul
          ref={list}
          className="-mx-6 min-h-0 flex-1 overflow-y-auto px-6"
          onScroll={(event) => {
            scrollRef.current = event.currentTarget.scrollTop;
          }}
        >
          {matching.map((card) => (
            <Row key={card.id} card={card} />
          ))}
        </ul>
      ) : cards.length === 0 ? (
        <Message text="No cards yet" />
      ) : (
        <Message text="No cards match" action={{ label: "Clear", onClick: clear }} />
      )}
      {choosing && (
        <FilterSheet
          filter={filter}
          onChange={changeFilter}
          onClose={() => setChoosing(false)}
          count={matching.length}
          withStates
        />
      )}
    </>
  );
}

function Row({ card }: { card: Card }) {
  const details = card.tags.length > 0 ? card.tags.map(showPath) : ["No tag"];
  if (card.state === "archived") details.push("Archived");
  return (
    <li className="border-b border-line">
      <Link to={`/library/${encodeURIComponent(card.id)}`} className="block py-[17px]">
        <span className="line-clamp-3 wrap-anywhere">{card.front}</span>
        <span className="mt-0.5 block text-xs wrap-anywhere text-muted">{details.join(" · ")}</span>
      </Link>
    </li>
  );
}
