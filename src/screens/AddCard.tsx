import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useCreateCard } from "../api/queries.ts";
import { CardForm, type CardFields } from "../ui/CardForm.tsx";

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
      setFields({ ...emptyCard, priority: card.priority, tags: card.tags });
      setSavedCount((count) => count + 1);
      front.current?.focus();
    } catch {
      // The form shows createCard.isError, and the fields are still filled in.
    } finally {
      saving.current = false;
    }
  };

  return {
    fields,
    front,
    change,
    open,
    save,
    saving: createCard.isPending,
    failed: createCard.isError,
    saved: savedCount > 0,
  };
}

export function AddCard({ newCard }: { newCard: ReturnType<typeof useNewCard> }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { fields, front, change, open, save, saving, failed, saved } = newCard;

  useLayoutEffect(() => {
    open();
    front.current?.focus();
    // Only when the form opens.
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);

  // The first page of a visit has the key "default", and nothing of the app to go back to.
  const close = () =>
    location.key === "default" ? navigate("/", { replace: true }) : navigate(-1);

  return (
    <CardForm
      title="Add card"
      fields={fields}
      onChange={change}
      onSave={save}
      onClose={close}
      saving={saving}
      frontRef={front}
      message={
        failed ? <span className="text-danger">Can’t save. Try again.</span> : saved && "Saved"
      }
    />
  );
}
