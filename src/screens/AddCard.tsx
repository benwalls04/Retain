import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { moveTags, type TagMoves } from "../../shared/tags.ts";
import { isTagGone, type useCreateCard } from "../api/queries.ts";
import { CardForm, tagGone, type CardFields } from "../ui/CardForm.tsx";
import { useClose } from "../ui/useClose.ts";

const emptyCard: CardFields = { front: "", back: "", priority: "medium", tags: [] };

const hasText = (fields: CardFields) => fields.front.trim() !== "" || fields.back.trim() !== "";

/**
 * The card or draft being added, and its save with `createCard`. Used above the screens, so that
 * leaving the form neither loses an unfinished card nor hides that a save failed.
 */
export function useNewCard(createCard: ReturnType<typeof useCreateCard>) {
  const front = useRef<HTMLTextAreaElement>(null);
  // Set at once, unlike createCard.isPending, so nothing slips in before the next render.
  const saving = useRef(false);
  const [fields, setFields] = useState(emptyCard);
  const [savedCount, setSavedCount] = useState(0);
  /** Closes the form. Null while it isn't open, so a save that ends then moves the user nowhere. */
  const closeFormRef = useRef<(() => void) | null>(null);

  // Hides "Saved" again. Each save starts the time over.
  useEffect(() => {
    if (savedCount === 0) return;
    const timer = setTimeout(() => setSavedCount(0), 2000);
    return () => clearTimeout(timer);
  }, [savedCount]);

  const change = (next: CardFields) => {
    if (!saving.current) setFields(next);
  };

  /** Starts over when the form opens, unless a card is unfinished or still being saved. */
  const open = () => {
    if (saving.current || hasText(fields)) return;
    setFields(emptyCard);
    setSavedCount(0);
    createCard.reset();
  };

  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    setSavedCount(0);
    try {
      await createCard.mutateAsync(fields);
      setFields(emptyCard);
      setSavedCount((count) => count + 1);
      closeFormRef.current?.();
    } catch {
      // The form shows createCard.isError, and the fields are still filled in.
    } finally {
      saving.current = false;
    }
  };

  /** Keeps an unfinished card's tag right after a tag was renamed or deleted. */
  const followTags = (moves: TagMoves) =>
    setFields((card) => ({ ...card, tags: moveTags(card.tags, moves) }));

  return {
    fields,
    front,
    closeFormRef,
    change,
    open,
    save,
    followTags,
    saving: createCard.isPending,
    problem: !createCard.isError
      ? null
      : isTagGone(createCard.error)
        ? tagGone
        : "Can’t save. Try again.",
    saved: savedCount > 0,
  };
}

interface AddCardProps {
  title: string;
  newCard: ReturnType<typeof useNewCard>;
  /** Where closing leads when the form was opened directly. */
  home: string;
  onOpen?: () => void;
}

export function AddCard({ title, newCard, home, onOpen }: AddCardProps) {
  const close = useClose(home);
  const { fields, front, closeFormRef, change, open, save, saving, problem } = newCard;

  useLayoutEffect(() => {
    open();
    onOpen?.();
    front.current?.focus();
    // Only when the form opens.
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);

  // Every time, because `close` depends on the latest address.
  useLayoutEffect(() => {
    closeFormRef.current = close;
    return () => {
      closeFormRef.current = null;
    };
  });

  return (
    <CardForm
      title={title}
      fields={fields}
      onChange={change}
      onSave={save}
      onClose={close}
      saving={saving}
      frontRef={front}
      message={problem && <span className="text-danger">{problem}</span>}
    />
  );
}
