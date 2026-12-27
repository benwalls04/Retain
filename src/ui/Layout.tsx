import { Link, NavLink, Outlet } from "react-router";
import { Column } from "./Column.tsx";
import { Icon } from "./Icon.tsx";

const screens = [
  { to: "/", name: "Review" },
  { to: "/library", name: "Library" },
  { to: "/settings", name: "Settings" },
];

interface LayoutProps {
  /** Whether a new card was just saved. */
  saved: boolean;
  draftsWaiting: boolean;
}

export function Layout({ saved, draftsWaiting }: LayoutProps) {
  return (
    <Column>
      <nav className="flex h-16 flex-none items-center gap-[22px] px-6">
        {screens.map(({ to, name }) => (
          <NavLink
            key={to}
            to={to}
            end
            className="flex h-11 items-center text-muted aria-[current=page]:font-semibold aria-[current=page]:text-ink"
          >
            {name}
            {to === "/library" && draftsWaiting && (
              <>
                <span className="ml-[5px] size-2 -translate-y-1.5 rounded-full bg-accent" />
                <span className="sr-only">, drafts waiting</span>
              </>
            )}
          </NavLink>
        ))}
        <Link
          to="/add"
          aria-label="Add card"
          className="ml-auto grid size-[54px] flex-none place-items-center rounded-full bg-accent text-on-accent"
        >
          <Icon name="plus" className="size-7" />
        </Link>
      </nav>
      <main className="flex min-h-0 flex-1 flex-col px-6 pt-2">
        <Outlet />
      </main>
      {/* Taps pass through to whatever is below. */}
      <output className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+44px)] flex justify-center">
        {saved && (
          <span className="rounded-field bg-ink px-5 py-2.5 text-sm font-semibold text-page">
            Saved
          </span>
        )}
      </output>
    </Column>
  );
}
