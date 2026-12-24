import { useState } from "react";
import { Navigate, useParams } from "react-router";
import type { CardState } from "../../shared/cards.ts";
import { useCards } from "../api/queries.ts";
import type { CardFields } from "../ui/CardForm.tsx";
import { CardsProblem } from "../ui/CardsProblem.tsx";
import { Column } from "../ui/Column.tsx";
import { EditCard } from "../ui/EditCard.tsx";
import { useClose } from "../ui/useClose.ts";

/** An unfinished edit, kept in case the sign-in expires and the sign-in screen takes over. */
export type EditDraft = { id: string; fields: CardFields } | null;

interface EditCardScreenProps {
  /** The address to return to, also used when the card can't be opened. */
  home: string;
  /** Opens only cards in this state. */
  state?: CardState;
  /** Kept above the screens. Whatever is at `home` clears it. */
  draft: EditDraft;
  setDraft: (draft: EditDraft) => void;
}

/** Edits the card whose id is in the address. */
export function EditCardScreen({ home, state, draft, setDraft }: EditCardScreenProps) {
  const { id } = useParams();
  const close = useClose(home);
  const query = useCards(state);
  const found = query.data?.find((card) => card.id === id);

  // Kept once found, so the form stays while a change here, or on another device, removes the card.
  const [opened, setOpened] = useState(found);
  if (found && found.id !== opened?.id) setOpened(found);

  if (opened && opened.id === id) {
    return (
      <EditCard
        key={opened.id}
        card={opened}
        draft={draft?.id === opened.id ? draft.fields : undefined}
        onDraft={(fields) => setDraft({ id: opened.id, fields })}
        onClose={close}
        onDone={close}
      />
    );
  }
  if (query.data) return <Navigate to={home} replace />;
  return (
    <Column>
      <main className="flex flex-1 flex-col px-6">
        <CardsProblem query={query} />
      </main>
    </Column>
  );
}
