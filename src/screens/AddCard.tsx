import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useCreateCard } from "../api/queries.ts";
import { CardForm, type CardFields } from "../ui/CardForm.tsx";
import { useClose } from "../ui/useClose.ts";

const emptyCard: CardFields = { front: "", back: "", priority: "medium", tags: [], typedTag: "" };

const hasText = (fields: CardFields) => fields.front.trim() !== "" || fields.back.trim() !== "";

/**
 * The card being added and its save. Used above the screens, so that leaving the form neither
 * loses an unfinished card nor hides that a save failed.
 */
export function useNewCard() {
  const createCard = useCreateCard();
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

  const save = async (card: CardFields) => {
    if (saving.current) return;
    saving.current = true;
    setSavedCount(0);
    try {
      const { typedTag: _, ...newCard } = card;
      await createCard.mutateAsync(newCard);
      setFields(emptyCard);
      setSavedCount((count) => count + 1);
      closeFormRef.current?.();
    } catch {
      // The form shows createCard.isError, and the fields are still filled in.
    } finally {
      saving.current = false;
    }
  };

  return {
    fields,
    front,
    closeFormRef,
    change,
    open,
    save,
    saving: createCard.isPending,
    failed: createCard.isError,
    saved: savedCount > 0,
  };
}

export function AddCard({ newCard }: { newCard: ReturnType<typeof useNewCard> }) {
  const close = useClose("/");
  const { fields, front, closeFormRef, change, open, save, saving, failed } = newCard;

  useLayoutEffect(() => {
    open();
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
      title="Add card"
      fields={fields}
      onChange={change}
      onSave={save}
      onClose={close}
      saving={saving}
      frontRef={front}
      message={failed && <span className="text-danger">Can’t save. Try again.</span>}
    />
  );
}
