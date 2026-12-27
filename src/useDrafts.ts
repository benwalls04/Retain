import { useRef, useState } from "react";
import type { Card, CardChanges } from "../shared/cards.ts";
import { moveTags, type TagMoves } from "../shared/tags.ts";
import {
  isCardGone,
  isTagGone,
  useDeleteDraft,
  useDraftCards,
  useEditCard,
  useReadDrafts,
  useReloadCards,
} from "./api/queries.ts";
import type { CardFields } from "./ui/CardForm.tsx";

const UNDO_TIME = 5000;

type Field = keyof CardFields;
export type TextField = "front" | "back";
type Value = CardFields[Field];

/** What the user entered in one field. */
interface Entry {
  value: Value;
  /** What the server has. Undefined when that isn't known, so the value has to be sent. */
  saved: Value | undefined;
}

type Entries = Partial<Record<Field, Entry>>;

export type DraftProblem = "save" | "tag" | "approve" | "discard";

interface DraftEdit {
  entries: Entries;
  problem: DraftProblem | null;
  saving: boolean;
  approving: boolean;
}

interface State {
  edits: Record<string, DraftEdit>;
  /** The discarded draft that Undo brings back. */
  discarded: string | null;
  /** Drafts being deleted, which no longer show. */
  deleting: string[];
}

const noEdit: DraftEdit = { entries: {}, problem: null, saving: false, approving: false };

const isBlank = (value: Value) => typeof value === "string" && value.trim() === "";
const isUnsaved = ({ value, saved }: Entry) => value !== saved;

const filterEntries = (entries: Entries, keep: (entry: Entry, field: Field) => boolean): Entries =>
  Object.fromEntries(
    Object.entries(entries).filter(([field, entry]) => keep(entry, field as Field)),
  );

/**
 * The drafts, with their unsaved edits and the one being discarded. Used above the screens, so
 * that the count and the dot agree with the list, and edits survive leaving it.
 */
export function useDrafts(signedIn: boolean) {
  const { data } = useDraftCards(signedIn);
  const { mutateAsync: editCard } = useEditCard();
  const { mutateAsync: deleteDraft } = useDeleteDraft();
  const readDrafts = useReadDrafts();
  const reload = useReloadCards();

  const [state, setState] = useState<State>({ edits: {}, discarded: null, deleting: [] });
  // The same state, up to date at once for saves that run between renders.
  const latest = useRef(state);
  const focused = useRef<{ id: string; field: TextField } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queues = useRef(new Map<string, Promise<void>>());

  const update = (changes: Partial<State>) => {
    latest.current = { ...latest.current, ...changes };
    setState(latest.current);
  };

  const editOf = (id: string) => latest.current.edits[id] ?? noEdit;

  const changeEdit = (id: string, changes: Partial<DraftEdit>) =>
    update({ edits: { ...latest.current.edits, [id]: { ...editOf(id), ...changes } } });

  const setEntry = (id: string, field: Field, entry: Entry) =>
    changeEdit(id, { entries: { ...editOf(id).entries, [field]: entry } });

  const forget = (id: string) =>
    update({
      edits: Object.fromEntries(
        Object.entries(latest.current.edits).filter(([other]) => other !== id),
      ),
    });

  /** Runs the requests for one draft in order, so an older one can't win. */
  const enqueue = (id: string, request: () => Promise<void>) => {
    queues.current.set(id, (queues.current.get(id) ?? Promise.resolve()).then(request));
  };

  /** Saves what isn't saved yet, except empty text. Approving does both in one request. */
  const send = async (id: string, approving: boolean) => {
    // Approved or discarded on another device, where an edit must not follow it.
    if (!readDrafts().some((draft) => draft.id === id)) {
      forget(id);
      return;
    }
    const sent = filterEntries(
      editOf(id).entries,
      (entry) => isUnsaved(entry) && !isBlank(entry.value),
    );
    if (!approving && Object.keys(sent).length === 0) return;
    const changes: CardChanges = Object.fromEntries(
      Object.entries(sent).map(([field, { value }]) => [field, value]),
    );
    if (approving) changes.state = "active";

    changeEdit(id, { saving: true });
    try {
      await editCard({ id, changes });
    } catch (error) {
      reload();
      if (isCardGone(error)) {
        forget(id);
        return;
      }
      const entries = Object.fromEntries(
        Object.entries(editOf(id).entries).map(([field, entry]) => [
          field,
          field in sent ? { ...entry, saved: undefined } : entry,
        ]),
      );
      changeEdit(id, {
        entries,
        saving: false,
        problem: isTagGone(error) ? "tag" : approving ? "approve" : "save",
        ...(approving && { approving: false }),
      });
      return;
    }
    if (approving) {
      forget(id);
      return;
    }
    const { entries, problem } = editOf(id);
    const marked: Entries = Object.fromEntries(
      Object.entries(entries).map(([field, entry]) => {
        const saved = sent[field as Field];
        return [field, saved ? { ...entry, saved: saved.value } : entry];
      }),
    );
    changeEdit(id, {
      // Text with the cursor in it stays as typed, although the server trims it.
      entries: filterEntries(
        marked,
        (entry, field) =>
          isUnsaved(entry) || (focused.current?.id === id && focused.current.field === field),
      ),
      saving: false,
      problem: problem === "save" || problem === "tag" ? null : problem,
    });
  };

  const save = (id: string) => enqueue(id, () => send(id, false));

  const isHidden = (id: string) =>
    latest.current.discarded === id || latest.current.deleting.includes(id);

  const saveAll = () => {
    for (const id of Object.keys(latest.current.edits)) if (!isHidden(id)) save(id);
  };

  /** Clears a message that a new try makes out of date. */
  const clearFailedAction = (id: string) => {
    const { problem } = editOf(id);
    if (problem === "approve" || problem === "discard") changeEdit(id, { problem: null });
  };

  const approve = (id: string) => {
    const { approving, entries } = editOf(id);
    if (approving || Object.values(entries).some(({ value }) => isBlank(value))) return;
    clearFailedAction(id);
    changeEdit(id, { approving: true });
    enqueue(id, () => send(id, true));
  };

  /** Deletes the discarded draft, which can't be undone anymore. */
  const finishDiscard = () => {
    clearTimeout(undoTimer.current);
    const id = latest.current.discarded;
    if (id === null) return;
    update({ discarded: null, deleting: [...latest.current.deleting, id] });
    enqueue(id, async () => {
      try {
        await deleteDraft(id);
        forget(id);
      } catch {
        reload();
        changeEdit(id, { problem: "discard" });
      }
      update({ deleting: latest.current.deleting.filter((other) => other !== id) });
    });
  };

  const discard = (id: string) => {
    if (editOf(id).approving) return;
    finishDiscard();
    clearFailedAction(id);
    update({ discarded: id });
    undoTimer.current = setTimeout(finishDiscard, UNDO_TIME);
  };

  const undo = () => {
    clearTimeout(undoTimer.current);
    update({ discarded: null });
  };

  const focusText = (id: string, field: TextField, text: string) => {
    focused.current = { id, field };
    if (!editOf(id).entries[field]) setEntry(id, field, { value: text, saved: text });
  };

  const changeText = (id: string, field: TextField, text: string) =>
    setEntry(id, field, { value: text, saved: editOf(id).entries[field]?.saved });

  const leaveText = (id: string, field: TextField) => {
    focused.current = null;
    const { entries } = editOf(id);
    if (entries[field] && isUnsaved(entries[field])) save(id);
    else changeEdit(id, { entries: filterEntries(entries, (_, other) => other !== field) });
  };

  const choose = (id: string, choice: { tags: string[] } | Pick<CardFields, "priority">) => {
    for (const [field, value] of Object.entries(choice)) {
      setEntry(id, field as Field, { value, saved: undefined });
    }
    save(id);
  };

  /** For leaving the list. Empty text goes back to what was saved. */
  const leave = () => {
    focused.current = null;
    finishDiscard();
    for (const [id, { entries, problem }] of Object.entries(latest.current.edits)) {
      const left = filterEntries(entries, (entry) => isUnsaved(entry) && !isBlank(entry.value));
      const settled = Object.keys(left).length === 0 && (problem === "save" || problem === "tag");
      changeEdit(id, { entries: left, problem: settled ? null : problem });
    }
    saveAll();
  };

  /** Keeps an unsaved tag right after a tag was renamed or deleted. */
  const followTags = (moves: TagMoves) => {
    for (const [id, { entries }] of Object.entries(latest.current.edits)) {
      const { tags } = entries;
      if (tags) setEntry(id, "tags", { ...tags, value: moveTags(tags.value as string[], moves) });
    }
  };

  /** A draft as the user sees it, with their unsaved edits. */
  const viewOf = (draft: Card) => {
    const { entries, ...edit } = state.edits[draft.id] ?? noEdit;
    const { front, back, priority, tags } = draft;
    const entered = Object.fromEntries(
      Object.entries(entries).map(([field, { value }]) => [field, value]),
    );
    return { ...edit, fields: { front, back, priority, tags, ...entered } as CardFields };
  };

  return {
    /** The drafts as saved, without any that are being discarded. */
    cards: (data ?? []).filter(
      ({ id }) => id !== state.discarded && !state.deleting.includes(id),
    ),
    discarded: state.discarded,
    viewOf,
    focusText,
    changeText,
    leaveText,
    choose,
    save,
    saveAll,
    approve,
    discard,
    undo,
    leave,
    followTags,
  };
}

export type DraftList = ReturnType<typeof useDrafts>;
