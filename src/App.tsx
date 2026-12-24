import { Navigate, Route, Routes } from "react-router";
import { useSession } from "./api/queries.ts";
import { AddCard, useNewCard } from "./screens/AddCard.tsx";
import { Library } from "./screens/Library.tsx";
import { Review } from "./screens/Review.tsx";
import { Settings } from "./screens/Settings.tsx";
import { SignIn } from "./screens/SignIn.tsx";
import { Column } from "./ui/Column.tsx";
import { Layout } from "./ui/Layout.tsx";
import { Message } from "./ui/Message.tsx";

export function App() {
  const session = useSession();
  const newCard = useNewCard();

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
      <Route element={<Layout />}>
        <Route index element={<Review />} />
        <Route path="library" element={<Library />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      <Route path="add" element={<AddCard newCard={newCard} />} />
    </Routes>
  );
}
