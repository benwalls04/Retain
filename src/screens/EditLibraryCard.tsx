import { useState } from "react";
import { Navigate, useParams } from "react-router";
import { useCards } from "../api/queries.ts";
import { CardsProblem } from "../ui/CardsProblem.tsx";
import { Column } from "../ui/Column.tsx";
import { EditCard } from "../ui/EditCard.tsx";
import { useClose } from "../ui/useClose.ts";
import type { LibraryView } from "./Library.tsx";

export function EditLibraryCard({ view }: { view: LibraryView }) {
  const { draft, setDraft } = view;
  const { id } = useParams();
  const close = useClose("/library");
  const query = useCards();
  const found = query.data?.find((card) => card.id === id);

  // Kept once found, so the form stays while a delete here, or on another device, removes the card.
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
  if (query.data) return <Navigate to="/library" replace />;
  return (
    <Column>
      <main className="flex flex-1 flex-col px-6">
        <CardsProblem query={query} />
      </main>
    </Column>
  );
}
