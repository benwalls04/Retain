import { useRef, useState } from "react";
import type { Card, CardChanges } from "../../shared/cards.ts";
import { isTagGone, useDeleteCard, useEditCard } from "../api/queries.ts";
import { CardForm, tagGone, type CardFields } from "./CardForm.tsx";
import { Sheet } from "./Sheet.tsx";

/** What happened to the card. */
export type EditOutcome = "saved" | "archived" | "unarchived" | "deleted";

const problems: Record<EditOutcome, string> = {
  saved: "Can’t save. Try again.",
  archived: "Can’t archive. Try again.",
  unarchived: "Can’t unarchive. Try again.",
  deleted: "Can’t delete. Try again.",
};

const toFields = ({ front, back, priority, tags }: Card): CardFields => ({
  front,
  back,
  priority,
  tags,
});

interface EditCardProps {
  card: Card;
  /** Unsaved fields to start from instead of the card's own. */
  draft?: CardFields | undefined;
  /** Called with the fields as they change, for keeping them outside this screen. */
  onDraft?: (fields: CardFields) => void;
  /** Leaves without having changed the card. */
  onClose: () => void;
  /** Called after the server confirms. The loaded cards are already up to date. */
  onDone: (outcome: EditOutcome) => void;
}

/** The whole screen for changing, archiving or deleting a card. Give it the card's id as its key. */
export function EditCard({ card, draft, onDraft, onClose, onDone }: EditCardProps) {
  // As it was on opening. A refresh in the background doesn't touch what is being edited.
  const [original] = useState(card);
  const [fields, setFields] = useState(draft ?? toFields(card));
  const [failed, setFailed] = useState<EditOutcome | null>(null);
  const [confirming, setConfirming] = useState(false);
  const editCard = useEditCard();
  const deleteCard = useDeleteCard();
  const saving = editCard.isPending || deleteCard.isPending;
  // Set at once, unlike `saving`, so a second tap can't slip in before the next render.
  const busy = useRef(false);
  // What earlier, failed saves sent. The server may have stored it even so.
  const attempted = useRef<CardChanges>({});

  const change = (next: CardFields) => {
    setFields(next);
    onDraft?.(next);
  };

  /** Only the fields to change, so a change made to another field elsewhere is kept. */
  const changesTo = ({ front, back, priority, tags }: CardFields): CardChanges => {
    const isChanged = ([name, value]: [string, unknown]) =>
      name in attempted.current ||
      JSON.stringify(value) !== JSON.stringify(original[name as keyof Card]);
    return Object.fromEntries(Object.entries({ front, back, priority, tags }).filter(isChanged));
  };

  const edit = (changes: CardChanges, outcome: EditOutcome) => {
    attempted.current = { ...attempted.current, ...changes };
    editCard.mutate({ id: card.id, changes }, start(outcome));
  };

  // Passed to `mutate`, which skips them if the user has left the screen by then.
  const start = (outcome: EditOutcome) => {
    busy.current = true;
    setFailed(null);
    return {
      onSuccess: () => onDone(outcome),
      onError: () => setFailed(outcome),
      onSettled: () => {
        busy.current = false;
      },
    };
  };

  const save = () => {
    if (busy.current) return;
    const changes = changesTo(fields);
    if (Object.keys(changes).length === 0) onClose();
    else edit(changes, "saved");
  };

  const archived = original.state === "archived";
  const toggleArchived = () => {
    if (busy.current) return;
    const state = archived ? "active" : "archived";
    edit({ ...changesTo(fields), state }, archived ? "unarchived" : "archived");
  };

  const remove = () => {
    setConfirming(false);
    if (!busy.current) deleteCard.mutate(card.id, start("deleted"));
  };

  return (
    <>
      <CardForm
        title="Edit card"
        fields={fields}
        onChange={change}
        onSave={save}
        onClose={onClose}
        saving={saving}
        message={
          failed && (
            <span className="text-danger">
              {failed !== "deleted" && isTagGone(editCard.error) ? tagGone : problems[failed]}
            </span>
          )
        }
      >
        {({ canSave }) => (
          <div className="flex flex-none justify-between py-2">
            <button
              type="button"
              aria-disabled={!canSave}
              className="h-11 cursor-pointer px-2 text-muted aria-disabled:cursor-default aria-disabled:opacity-60"
              onClick={() => canSave && toggleArchived()}
            >
              {archived ? "Unarchive" : "Archive"}
            </button>
            <button
              type="button"
              aria-disabled={saving}
              className="h-11 cursor-pointer px-2 text-danger aria-disabled:cursor-default aria-disabled:opacity-60"
              onClick={() => !saving && setConfirming(true)}
            >
              Delete
            </button>
          </div>
        )}
      </CardForm>
      {confirming && (
        <Sheet label="Delete this card?" onClose={() => setConfirming(false)}>
          <h2 className="text-xl font-semibold">Delete this card?</h2>
          <p className="mt-1 mb-6 text-muted">You can’t undo this.</p>
          <button type="button" className="btn bg-danger text-on-danger" onClick={remove}>
            Delete
          </button>
          <button
            type="button"
            className="btn mt-3 bg-chip text-ink"
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
        </Sheet>
      )}
    </>
  );
}
