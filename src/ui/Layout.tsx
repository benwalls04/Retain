import { NavLink, Outlet } from "react-router";
import { Column } from "./Column.tsx";

const screens = [
  { to: "/", name: "Review" },
  { to: "/library", name: "Library" },
  { to: "/settings", name: "Settings" },
];

export function Layout() {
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
          </NavLink>
        ))}
        {/* The add button goes here. */}
        <div className="ml-auto size-[54px] flex-none" />
      </nav>
      <main className="flex min-h-0 flex-1 flex-col px-6 pt-2">
        <Outlet />
      </main>
    </Column>
  );
}
