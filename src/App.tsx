import { Navigate, Route, Routes } from "react-router";
import { useCreateCard, useCreateDraft, useSession, type OnTagMoved } from "./api/queries.ts";
import { followTags } from "./filters.ts";
import { useReviewSession } from "./review/ReviewProvider.tsx";
import { AddCard, useNewCard } from "./screens/AddCard.tsx";
import { EditCardScreen } from "./screens/EditCardScreen.tsx";
import { Library, useLibraryView } from "./screens/Library.tsx";
import { Review, useReviewEdit } from "./screens/Review.tsx";
import { Settings } from "./screens/Settings.tsx";
import { SignIn } from "./screens/SignIn.tsx";
import { Column } from "./ui/Column.tsx";
import { Layout } from "./ui/Layout.tsx";
import { Message } from "./ui/Message.tsx";
import { useDrafts } from "./useDrafts.ts";

export function App() {
  const session = useSession();
  const newCard = useNewCard(useCreateCard());
  const newDraft = useNewCard(useCreateDraft());
  const drafts = useDrafts(session.data === true);
  const libraryView = useLibraryView();
  const reviewEdit = useReviewEdit();
  const reviewSession = useReviewSession();

  /** What was chosen before a tag was renamed or deleted moves along with it. */
  const followTag: OnTagMoved = (moves, { tag, name }, before) => {
    const deleted = name === undefined ? tag : undefined;
    libraryView.follow(moves, before, deleted);
    newCard.followTags(moves);
    newDraft.followTags(moves);
    drafts.followTags(moves);
    reviewSession.updateFilter((filter) => ({
      ...filter,
      tags: followTags(filter.tags, moves, deleted),
    }));
  };

  if (session.data === undefined) {
    // Counts rather than isError, which is false again while a retry runs.
    if (session.failureCount === 0 && session.errorUpdateCount === 0) return null;
    return (
      <Column>
        <main className="flex flex-1 flex-col px-6">
          <Message
            text="Can’t reach Retain"
            action={{
              label: "Try again",
              onClick: () => void session.refetch(),
              disabled: session.isFetching,
            }}
          />
        </main>
      </Column>
    );
  }

  if (!session.data) return <SignIn />;

  return (
    <Routes>
      <Route
        element={
          <Layout
            // "Discarded" shows in the same place.
            saved={(newCard.saved || newDraft.saved) && drafts.discarded === null}
            draftsWaiting={drafts.cards.length > 0}
          />
        }
      >
        <Route index element={<Review edit={reviewEdit} />} />
        <Route
          path="library"
          element={<Library view={libraryView} drafts={drafts} onTagMoved={followTag} />}
        />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      <Route
        path="edit/:id"
        element={
          <EditCardScreen
            home="/"
            state="active"
            draft={reviewEdit.draft}
            setDraft={reviewEdit.setDraft}
          />
        }
      />
      <Route
        path="library/:id"
        element={
          <EditCardScreen
            home="/library"
            draft={libraryView.draft}
            setDraft={libraryView.setDraft}
          />
        }
      />
      <Route path="add" element={<AddCard title="Add card" newCard={newCard} home="/" />} />
      <Route
        path="library/new"
        element={
          <AddCard
            title="New draft"
            newCard={newDraft}
            home="/library"
            // Closing leads back to the drafts, even after a reload.
            onOpen={() => libraryView.setSide("drafts")}
          />
        }
      />
    </Routes>
  );
}
