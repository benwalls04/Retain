import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Card } from "../../shared/cards.ts";
import { useCards } from "../api/queries.ts";
import { isFiltering, lastLevel, matchesFilter, matchesSearch, noFilter } from "../filters.ts";
import type { CardFields } from "../ui/CardForm.tsx";
import { CardsProblem } from "../ui/CardsProblem.tsx";
import { FilterSheet } from "../ui/FilterSheet.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Message } from "../ui/Message.tsx";

/** What the Library shows. Used above the screens, so that it survives leaving the Library. */
export function useLibraryView() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(noFilter);
  const scrollRef = useRef(0);
  /** An unfinished edit, kept in case the sign-in expires and the sign-in screen takes over. */
  const [draft, setDraft] = useState<{ id: string; fields: CardFields } | null>(null);
  return { search, setSearch, filter, setFilter, scrollRef, draft, setDraft };
}

export type LibraryView = ReturnType<typeof useLibraryView>;

export function Library({ view }: { view: LibraryView }) {
  const { search, setSearch, filter, setFilter, scrollRef, setDraft } = view;
  const query = useCards();
  const [choosing, setChoosing] = useState(false);
  const list = useRef<HTMLUListElement>(null);

  const cards = query.data;
  const matching = (cards ?? [])
    .filter((card) => matchesFilter(card, filter) && matchesSearch(card, search))
    .reverse();
  const loaded = cards !== undefined;

  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = scrollRef.current;
  }, [loaded, scrollRef]);

  // Being here again means that an edit was saved or given up.
  useLayoutEffect(() => {
    setDraft(null);
  }, [setDraft]);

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
      <h1 className="sr-only">Library</h1>
      {!cards ? (
        <CardsProblem query={query} />
      ) : (
        <>
          <div className="mb-2 flex flex-none items-center gap-3">
            <label className="flex min-w-0 flex-1 items-center gap-3 rounded-field bg-card px-[18px] py-3.5 text-muted outline-offset-2 outline-accent has-focus-visible:outline-2">
              <Icon name="find" />
              <input
                type="search"
                aria-label="Search"
                placeholder="Search"
                autoComplete="off"
                enterKeyHint="search"
                value={search}
                onChange={(event) => changeSearch(event.target.value)}
                className="min-w-0 flex-1 text-ink outline-none"
              />
            </label>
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
              cards={cards}
              filter={filter}
              onChange={changeFilter}
              onClose={() => setChoosing(false)}
              count={matching.length}
              withStates
            />
          )}
        </>
      )}
    </>
  );
}

function Row({ card }: { card: Card }) {
  const details = card.tags.map(lastLevel);
  if (card.state === "archived") details.unshift("Archived");
  return (
    <li className="border-b border-line">
      <Link to={`/library/${encodeURIComponent(card.id)}`} className="block py-[17px]">
        <span className="line-clamp-3 wrap-anywhere">{card.front}</span>
        {details.length > 0 && (
          <span className="mt-0.5 block text-xs wrap-anywhere text-muted">
            {details.join(" · ")}
          </span>
        )}
      </Link>
    </li>
  );
}
